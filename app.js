'use strict';

const Homey = require('homey');

class ElectraSmartApp extends Homey.App {
  /**
   * onInit is called when the app is initialized.
   */
  async onInit() {
    this.log('ElectraSmart has been initialized');
  }
}

module.exports = ElectraSmartApp;
