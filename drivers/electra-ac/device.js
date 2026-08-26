'use strict';

const Homey = require('homey');
const ElectraDevice = require('../../lib/ElectraDevice');

class ElectraACDevice extends Homey.Device {
  /**
   * onInit is called when the device is initialized.
   */
  async onInit() {
    this.log('ElectraACDevice has been initialized');

    const store = this.getStore();
    const data = this.getData();

    // Initialize Electra device
    this.electraDevice = new ElectraDevice(
      store.imei,
      store.token,
      data.id
    );

    // Register capability listeners
    this.registerCapabilityListener('onoff', this.onCapabilityOnOff.bind(this));
    this.registerCapabilityListener('target_temperature', this.onCapabilityTargetTemperature.bind(this));
    this.registerCapabilityListener('ac_mode', this.onCapabilityACMode.bind(this));
    this.registerCapabilityListener('fan_speed', this.onCapabilityFanSpeed.bind(this));

    // Initial status update
    await this.updateStatus();

    // Set up polling interval (every 30 seconds for more responsive updates)
    this.pollInterval = setInterval(async () => {
      try {
        await this.updateStatus();
      } catch (error) {
        this.error('Failed to update status:', error);
      }
    }, 30000);
  }

  /**
   * onAdded is called when the user adds the device
   */
  async onAdded() {
    this.log('ElectraACDevice has been added');
  }

  /**
   * onSettings is called when the user updates the device's settings
   */
  async onSettings({ oldSettings, newSettings, changedKeys }) {
    this.log('ElectraACDevice settings where changed');
  }

  /**
   * onRenamed is called when the user updates the device's name
   */
  async onRenamed(name) {
    this.log('ElectraACDevice was renamed');
  }

  /**
   * onDeleted is called when the user deleted the device
   */
  async onDeleted() {
    this.log('ElectraACDevice has been deleted');
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  /**
   * Update device status from AC unit
   */
  async updateStatus() {
    try {
      await this.electraDevice.fetchStatus();
      const status = this.electraDevice.getStatus();

      if (status) {
        await this.setCapabilityValue('onoff', status.isOn);
        await this.setCapabilityValue('target_temperature', status.targetTemperature);
        await this.setCapabilityValue('ac_mode', status.acMode);
        await this.setCapabilityValue('fan_speed', status.fanSpeed);

        if (status.currentTemperature !== null) {
          await this.setCapabilityValue('measure_temperature', status.currentTemperature);
        }

        // A successful API call only proves the Electra cloud answered. If the
        // AC itself has stopped reporting, the cloud keeps serving the last
        // snapshot it uploaded, so the values above are stale and any command
        // we send is queued but never delivered.
        const liveness = this.electraDevice.getLiveness();
        if (liveness.stale) {
          const staleMinutes = Math.round(liveness.staleForMs / 60000);
          this.log(`AC has not reported to the Electra cloud for ${staleMinutes} min`);
          this.setUnavailable(`AC is not reporting to the Electra cloud (last update ${staleMinutes} min ago). Check the unit's Wi-Fi connection.`);
        } else {
          this.setAvailable();
        }
      }
    } catch (error) {
      this.error('Failed to update status:', error);
      this.setUnavailable('Failed to connect to AC unit');
      throw error;
    }
  }

  /**
   * Handle onoff capability changes
   */
  async onCapabilityOnOff(value) {
    this.log('onoff changed to:', value);

    try {
      if (value) {
        // Try to restore last settings from persistent storage
        const store = this.getStore();
        const lastSettings = store.lastSettings;

        let acMode, temperature, fanSpeed;

        if (lastSettings) {
          // Use saved settings from when AC was last turned off
          this.log('Restoring last settings:', lastSettings);
          acMode = lastSettings.acMode;
          temperature = lastSettings.temperature;
          fanSpeed = lastSettings.fanSpeed;
        } else {
          // Fallback to current capability values or defaults
          this.log('No saved settings found, using current values or defaults');
          acMode = this.getCapabilityValue('ac_mode') || 'COOL';
          temperature = this.getCapabilityValue('target_temperature') || 24;
          fanSpeed = this.getCapabilityValue('fan_speed') || 'AUTO';
        }

        await this.electraDevice.turnOn({
          acMode: acMode,
          temperature: temperature,
          fanSpeed: fanSpeed
        });
      } else {
        // Save current settings before turning off
        const currentSettings = {
          acMode: this.getCapabilityValue('ac_mode'),
          temperature: this.getCapabilityValue('target_temperature'),
          fanSpeed: this.getCapabilityValue('fan_speed')
        };

        this.log('Saving current settings before turning off:', currentSettings);
        await this.setStoreValue('lastSettings', currentSettings);

        await this.electraDevice.turnOff();
      }

      // Update status after command
      await this.updateStatus();
    } catch (error) {
      this.error('Failed to change onoff:', error);
      throw new Error('Failed to turn ' + (value ? 'on' : 'off') + ' the AC unit');
    }
  }

  /**
   * Handle target_temperature capability changes
   */
  async onCapabilityTargetTemperature(value) {
    this.log('target_temperature changed to:', value);

    try {
      await this.electraDevice.modifyOperation({
        temperature: value
      });

      // Update status after command
      await this.updateStatus();
    } catch (error) {
      this.error('Failed to change temperature:', error);
      throw new Error('Failed to set temperature');
    }
  }

  /**
   * Handle ac_mode capability changes
   */
  async onCapabilityACMode(value) {
    this.log('ac_mode changed to:', value);

    try {
      await this.electraDevice.modifyOperation({
        acMode: value
      });

      // Update onoff status based on mode
      const isOn = value !== 'STBY';
      await this.setCapabilityValue('onoff', isOn);

      // Update status after command
      await this.updateStatus();
    } catch (error) {
      this.error('Failed to change AC mode:', error);
      throw new Error('Failed to change AC mode');
    }
  }

  /**
   * Handle fan_speed capability changes
   */
  async onCapabilityFanSpeed(value) {
    this.log('fan_speed changed to:', value);

    try {
      await this.electraDevice.modifyOperation({
        fanSpeed: value
      });

      // Update status after command
      await this.updateStatus();
    } catch (error) {
      this.error('Failed to change fan speed:', error);
      throw new Error('Failed to change fan speed');
    }
  }
}

module.exports = ElectraACDevice;
