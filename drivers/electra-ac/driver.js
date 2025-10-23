'use strict';

const Homey = require('homey');
const ElectraAPI = require('../../lib/ElectraAPI');

class ElectraACDriver extends Homey.Driver {
  /**
   * onInit is called when the driver is initialized.
   */
  async onInit() {
    this.log('ElectraACDriver has been initialized');
  }

  /**
   * onPair is called when a user starts pairing
   */
  async onPair(session) {
    let imei = '';
    let token = '';
    let phone = '';
    const api = new ElectraAPI();

    // Handle authentication method selection
    session.setHandler('method_selected', async (method) => {
      await session.showView(method === 'phone' ? 'phone_number' : 'login_credentials');
    });

    // Handle OTP sending
    session.setHandler('send_otp', async (phoneNumber) => {
      phone = phoneNumber;
      imei = await api.sendOtpRequest(phone);
      await session.showView('otp_code');
      return true;
    });

    // Provide phone number to OTP view
    session.setHandler('get_phone_number', async () => phone);

    // Handle OTP verification
    session.setHandler('otp_entered', async (otp) => {
      try {
        const credentials = await api.verifyOtp(imei, phone, otp);
        imei = credentials.imei;
        token = credentials.token;
        await session.showView('list_devices');
        return true;
      } catch (error) {
        this.error('OTP verification failed:', error.message);
        throw error;
      }
    });

    // Handle resend OTP
    session.setHandler('resend_otp', async () => {
      imei = await api.sendOtpRequest(phone);
      return true;
    });

    // Handle manual credentials login
    session.setHandler('login', async (data) => {
      imei = data.username;
      token = data.password;
      await api.generateSid(imei, token);
      return true;
    });

    // List devices
    session.setHandler('list_devices', async () => {
      const sid = await api.generateSid(imei, token);
      const devices = await api.getDevices(imei, token, sid);

      return devices.map(device => ({
        name: device.name || `Electra AC ${device.id}`,
        data: { id: device.id },
        store: { imei, token }
      }));
    });
  }
}

module.exports = ElectraACDriver;
