'use strict';

const fetch = require('node-fetch');

/**
 * ElectraAPI - Node.js client for Electra Smart AC API
 * Based on the electrasmart Python library
 */
class ElectraAPI {
  constructor() {
    this.URL = 'https://app.ecpiot.co.il/mobile/mobilecommand';
    this.HEADERS = {
      'user-agent': 'Electra Client',
      'Content-Type': 'application/json'
    };
    this.MOCK_OS_DATA = {
      os: 'android',
      osver: 'M4B30Z'
    };
    this.MIN_TIME_BETWEEN_SID_UPDATES = 60000; // 60 seconds in milliseconds
  }

  /**
   * Generate a random request ID
   */
  _generateRequestId() {
    return Math.floor(Math.random() * 1000) + 1000; // 1000-1999
  }

  /**
   * Send a POST request to the Electra API
   * @param {string} cmd - Command name
   * @param {object} data - Command data
   * @param {string} sid - Session ID (optional)
   * @param {boolean} osDetails - Include OS details
   * @param {boolean} isSecondTry - Is this a retry attempt
   * @returns {Promise<object>} Response data
   */
  async post(cmd, data, sid = null, osDetails = false, isSecondTry = false) {
    // If osDetails is true, merge MOCK_OS_DATA into the data object (not postData!)
    if (osDetails) {
      data = Object.assign({}, data, this.MOCK_OS_DATA);
    }

    const postData = {
      pvdid: 1,
      id: this._generateRequestId(),
      cmd: cmd,
      data: data
    };

    if (sid) {
      postData.sid = sid;
    }

    try {
      const response = await fetch(this.URL, {
        method: 'POST',
        headers: this.HEADERS,
        body: JSON.stringify(postData)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      const isAuthCommand = cmd === 'SEND_OTP' || cmd === 'CHECK_OTP' || cmd === 'VALIDATE_TOKEN';

      if (result.status !== 0) {
        if (!isSecondTry && !isAuthCommand) {
          throw new Error('RENEW_SID_AND_RETRY');
        }
        throw new Error(`API Error (status): ${result.status}`);
      }

      if (result.data?.res !== undefined && result.data.res !== 0) {
        throw new Error(`API Error (res): ${result.data.res} - ${result.data.res_desc || 'Unknown error'}`);
      }

      return result.data;
    } catch (error) {
      if (error.message === 'RENEW_SID_AND_RETRY' && !isSecondTry) {
        throw error; // Let the caller handle SID renewal
      }
      throw error;
    }
  }

  /**
   * Generate a random IMEI
   * @returns {string} Generated IMEI
   */
  generateImei() {
    const randomNum = Math.floor(Math.random() * (99999999 - 10000000 + 1)) + 10000000;
    return `2b950000${randomNum}`;
  }

  /**
   * Send OTP request to phone number
   * @param {string} phone - Phone number (10 digits, e.g., '0524001234')
   * @returns {Promise<string>} Generated IMEI to use with OTP verification
   */
  async sendOtpRequest(phone) {
    // Generate IMEI and send it WITH the request (not receive it from response)
    const imei = this.generateImei();

    await this.post(
      'SEND_OTP',
      { imei, phone },
      null,
      false // osDetails - NOT needed for SEND_OTP according to Python library
    );

    return imei;
  }

  /**
   * Verify OTP and get authentication token
   * @param {string} imei - IMEI from sendOtpRequest
   * @param {string} phone - Phone number
   * @param {string} otp - OTP code received via SMS
   * @returns {Promise<{imei: string, token: string}>} Credentials
   */
  async verifyOtp(imei, phone, otp) {
    try {
      const result = await this.post('CHECK_OTP', { imei, phone, code: otp }, null, true);

      if (!result.token) {
        throw new Error('No token received from CHECK_OTP');
      }

      return { imei, token: result.token };
    } catch (error) {
      // Provide user-friendly error messages for common error codes
      if (error.message.includes('res): 99')) {
        throw new Error('Invalid or expired OTP code. Please request a new code.');
      }
      if (error.message.includes('res): 98')) {
        throw new Error('OTP verification limit exceeded. Please try again later.');
      }
      if (error.message.includes('res): 97')) {
        throw new Error('Phone number already registered. Use existing credentials.');
      }
      throw error;
    }
  }

  /**
   * Generate a new session ID (SID)
   * @param {string} imei - Device IMEI
   * @param {string} token - Authentication token
   * @returns {Promise<string>} Session ID
   */
  async generateSid(imei, token) {
    const result = await this.post(
      'VALIDATE_TOKEN',
      { imei, token },
      null,
      true
    );
    return result.sid;
  }

  /**
   * Get list of AC devices
   * @param {string} imei - Device IMEI
   * @param {string} token - Authentication token
   * @param {string} sid - Session ID
   * @returns {Promise<Array>} List of devices
   */
  async getDevices(imei, token, sid) {
    const result = await this.post(
      'GET_DEVICES',
      { imei, token },
      sid
    );
    return result.devices || [];
  }

  /**
   * Get last telemetry data for a device
   * @param {string} acId - AC device ID
   * @param {string} sid - Session ID
   * @param {boolean} osDetails - Include OS details
   * @param {boolean} isSecondTry - Is this a retry attempt
   * @returns {Promise<object>} Telemetry data
   */
  async getLastTelemetry(acId, sid, osDetails = false, isSecondTry = false) {
    const result = await this.post(
      'GET_LAST_TELEMETRY',
      {
        id: acId,
        commandName: 'OPER,DIAG_L2,HB'
      },
      sid,
      osDetails,
      isSecondTry
    );

    if (result.commandJson) {
      // Handle both string and object responses
      if (typeof result.commandJson === 'string') {
        return JSON.parse(result.commandJson);
      }
      return result.commandJson;
    }
    return null;
  }

  /**
   * Send a command to control the AC
   * @param {string} acId - AC device ID
   * @param {object} commandData - Command parameters
   * @param {string} sid - Session ID
   * @param {boolean} osDetails - Include OS details
   * @param {boolean} isSecondTry - Is this a retry attempt
   * @returns {Promise<object>} Command result
   */
  async sendCommand(acId, commandData, sid, osDetails = false, isSecondTry = false) {
    const result = await this.post(
      'SEND_COMMAND',
      {
        id: acId,
        commandJson: JSON.stringify(commandData)
      },
      sid,
      osDetails,
      isSecondTry
    );
    return result;
  }
}

module.exports = ElectraAPI;
