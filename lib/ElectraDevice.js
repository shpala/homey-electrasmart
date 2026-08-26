'use strict';

const ElectraAPI = require('./ElectraAPI');

/**
 * ElectraDevice - Manages a single Electra AC unit
 */
class ElectraDevice {
  constructor(imei, token, acId, useSingleSid = false) {
    this.imei = imei;
    this.token = token;
    this.acId = acId;
    this.useSingleSid = useSingleSid;
    this.api = new ElectraAPI();
    this.sid = null;
    this.lastSidUpdate = 0;
    this._status = null;
    this._model = null;
    this._liveness = { fingerprint: null, lastChange: 0 };
  }

  /**
   * Renew the session ID
   */
  async renewSid() {
    const now = Date.now();
    if (this.sid && (now - this.lastSidUpdate) < this.api.MIN_TIME_BETWEEN_SID_UPDATES) {
      return this.sid;
    }

    this.sid = await this.api.generateSid(this.imei, this.token);
    this.lastSidUpdate = now;
    return this.sid;
  }

  /**
   * Execute a POST request with automatic SID renewal on failure
   */
  async _postWithSidCheck(method, ...args) {
    try {
      await this.renewSid();
      return await method.call(this.api, ...args, this.sid);
    } catch (error) {
      if (error.message === 'RENEW_SID_AND_RETRY') {
        // Force SID renewal
        this.lastSidUpdate = 0;
        await this.renewSid();
        return await method.call(this.api, ...args, this.sid, false, true);
      }
      throw error;
    }
  }

  /**
   * Fetch the current device status
   */
  async fetchStatus() {
    const rawStatus = await this._postWithSidCheck(
      this.api.getLastTelemetry,
      this.acId
    );

    // Parse nested JSON strings
    this._status = {};
    if (rawStatus) {
      // Parse OPER section
      if (rawStatus.OPER) {
        this._status.OPER = typeof rawStatus.OPER === 'string'
          ? JSON.parse(rawStatus.OPER)
          : rawStatus.OPER;
      }

      // Parse DIAG_L2 section
      if (rawStatus.DIAG_L2) {
        this._status.DIAG_L2 = typeof rawStatus.DIAG_L2 === 'string'
          ? JSON.parse(rawStatus.DIAG_L2)
          : rawStatus.DIAG_L2;
      }

      // Parse HB section
      if (rawStatus.HB) {
        this._status.HB = typeof rawStatus.HB === 'string'
          ? JSON.parse(rawStatus.HB)
          : rawStatus.HB;
      }
    }

    // Detect AC model capabilities
    if (this._status && this._status.OPER && this._status.OPER.OPER) {
      this._model = {
        hasOnOffFlag: 'TURN_ON_OFF' in this._status.OPER.OPER
      };
    }

    this._updateLiveness();

    return this._status;
  }

  /**
   * Build a fingerprint from the counters the AC increments every time it
   * reports to the cloud.
   *
   * getLastTelemetry() returns the last snapshot the unit uploaded, and keeps
   * returning it unchanged if the unit stops reporting. A successful API call
   * therefore only proves the cloud is reachable - not the AC. When these
   * counters stop advancing, we are looking at a stale snapshot.
   *
   * Returns null when no counter is present, in which case liveness is unknown
   * and we never report staleness.
   */
  _livenessFingerprint() {
    if (!this._status) return null;

    const parts = [];

    const hb = (this._status.HB && (this._status.HB.HB || this._status.HB)) || null;
    if (hb && hb.HB_CNT !== undefined) {
      parts.push(`HB_CNT:${hb.HB_CNT}`);
    }

    const diag = (this._status.DIAG_L2 && (this._status.DIAG_L2.DIAG_L2 || this._status.DIAG_L2)) || null;
    if (diag) {
      for (const counter of ['IDU_RX_CNT', 'IDU_TX_CNT']) {
        if (diag[counter] !== undefined) {
          parts.push(`${counter}:${diag[counter]}`);
        }
      }
    }

    return parts.length > 0 ? parts.join('|') : null;
  }

  /**
   * Record whether this fetch showed any sign of the AC reporting since the
   * previous one.
   */
  _updateLiveness() {
    const fingerprint = this._livenessFingerprint();
    if (fingerprint === null) return;

    if (this._liveness.fingerprint !== fingerprint) {
      this._liveness.fingerprint = fingerprint;
      this._liveness.lastChange = Date.now();
    }
  }

  /**
   * Report how long the AC has gone without sending fresh telemetry.
   *
   * `known` is false until we have seen at least one fingerprint, so a device
   * that is offline before the app starts is only flagged once the threshold
   * has elapsed from first contact - never immediately.
   */
  getLiveness() {
    const { fingerprint, lastChange } = this._liveness;

    if (fingerprint === null || lastChange === 0) {
      return { known: false, stale: false, staleForMs: 0 };
    }

    const staleForMs = Date.now() - lastChange;

    return {
      known: true,
      stale: staleForMs >= ElectraDevice.STALE_THRESHOLD_MS,
      staleForMs
    };
  }

  /**
   * Get current temperature from DIAG_L2
   */
  getCurrentTemperature() {
    if (!this._status || !this._status.DIAG_L2) {
      return null;
    }

    // Handle nested DIAG_L2.DIAG_L2 structure
    const diag = this._status.DIAG_L2.DIAG_L2 || this._status.DIAG_L2;
    const tempSensors = ['I_RAT', 'I_CALC_AT', 'I_RCT'];

    for (const sensor of tempSensors) {
      if (diag[sensor] !== undefined) {
        const temp = parseFloat(diag[sensor]);
        if (!isNaN(temp) && temp >= -5 && temp <= 42) {
          return Math.round(temp);
        }
      }
    }

    return null;
  }

  /**
   * Parse device status into a readable format
   */
  getStatus() {
    if (!this._status || !this._status.OPER || !this._status.OPER.OPER) {
      return null;
    }

    const oper = this._status.OPER.OPER;
    const isOn = this._model?.hasOnOffFlag
      ? oper.TURN_ON_OFF === 'ON'
      : oper.AC_MODE !== 'STBY';

    return {
      isOn: isOn,
      acMode: oper.AC_MODE || 'STBY',
      fanSpeed: oper.FANSPD || oper.FAN_SPEED || 'AUTO',
      targetTemperature: parseInt(oper.SPT) || 24,
      currentTemperature: this.getCurrentTemperature(),
      shabat: oper.SHABAT === 'ON',
      sleep: oper.SLEEP === 'ON' || oper.AC_SLEEP === 'ON',
      ifeel: oper.IFEEL === 'ON'
    };
  }

  /**
   * Turn off the AC unit
   */
  async turnOff() {
    await this.fetchStatus();

    const oper = { ...this._status.OPER.OPER };

    if (this._model?.hasOnOffFlag) {
      oper.TURN_ON_OFF = 'OFF';
    } else {
      oper.AC_MODE = 'STBY';
    }

    return await this._postWithSidCheck(
      this.api.sendCommand,
      this.acId,
      { OPER: oper }
    );
  }

  /**
   * Modify AC operation parameters
   */
  async modifyOperation({ acMode, fanSpeed, temperature, shabat, sleep, ifeel }) {
    await this.fetchStatus();

    const oper = { ...this._status.OPER.OPER };

    // Handle power on/off based on model
    if (acMode !== undefined) {
      if (this._model?.hasOnOffFlag) {
        if (acMode === 'STBY') {
          oper.TURN_ON_OFF = 'OFF';
        } else {
          oper.TURN_ON_OFF = 'ON';
          oper.AC_MODE = acMode;
        }
      } else {
        oper.AC_MODE = acMode;
      }
    }

    // Update other parameters if provided
    if (fanSpeed !== undefined) {
      // Support both FANSPD and FAN_SPEED
      if ('FANSPD' in oper) {
        oper.FANSPD = fanSpeed;
      } else {
        oper.FAN_SPEED = fanSpeed;
      }
    }

    if (temperature !== undefined) {
      // Convert to appropriate format based on current value type
      const currentSpt = this._status.OPER.OPER.SPT;
      oper.SPT = typeof currentSpt === 'number'
        ? Math.round(temperature)
        : String(Math.round(temperature));
    }

    if (shabat !== undefined && 'SHABAT' in oper) {
      oper.SHABAT = shabat ? 'ON' : 'OFF';
    }

    if (sleep !== undefined && ('AC_SLEEP' in oper || 'SLEEP' in oper)) {
      if ('SLEEP' in oper) {
        oper.SLEEP = sleep ? 'ON' : 'OFF';
      } else {
        oper.AC_SLEEP = sleep ? 'ON' : 'OFF';
      }
    }

    if (ifeel !== undefined && 'IFEEL' in oper) {
      oper.IFEEL = ifeel ? 'ON' : 'OFF';
    }

    // Set default source
    oper.AC_STSRC = 'WI-FI';

    return await this._postWithSidCheck(
      this.api.sendCommand,
      this.acId,
      { OPER: oper }
    );
  }

  /**
   * Turn on the AC unit with optional parameters
   */
  async turnOn({ acMode = 'COOL', fanSpeed, temperature } = {}) {
    return await this.modifyOperation({ acMode, fanSpeed, temperature });
  }
}

/**
 * How long the reporting counters may stand still before the AC is considered
 * unreachable. The unit's own diagnostic period (DIAG_L2_PRD) is typically
 * 3600s, so this is deliberately generous to avoid flapping.
 */
ElectraDevice.STALE_THRESHOLD_MS = 30 * 60 * 1000;

module.exports = ElectraDevice;
