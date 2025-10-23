#!/usr/bin/env node
'use strict';

/**
 * Test sending commands to AC
 * Usage: node test-command.js <IMEI> <TOKEN> <AC_ID> <COMMAND>
 * Commands: on, off, temp:<value>, cool, heat, fan, dry
 */

const ElectraDevice = require('./lib/ElectraDevice');

async function testCommand(imei, token, acId, command) {
  console.log('🔍 Testing AC Command\n');
  console.log(`IMEI: ${imei}`);
  console.log(`Token: ${token.substring(0, 10)}...`);
  console.log(`AC ID: ${acId}`);
  console.log(`Command: ${command}\n`);

  try {
    const device = new ElectraDevice(imei, token, acId);

    console.log('Step 1: Fetching current status...');
    await device.fetchStatus();
    const beforeStatus = device.getStatus();
    console.log('✓ Current status:');
    console.log(`  Power: ${beforeStatus.isOn ? 'ON' : 'OFF'}`);
    console.log(`  Mode: ${beforeStatus.acMode}`);
    console.log(`  Temp: ${beforeStatus.targetTemperature}°C`);
    console.log(`  Fan: ${beforeStatus.fanSpeed}\n`);

    console.log('Step 2: Sending command...');

    if (command === 'on') {
      await device.turnOn();
      console.log('✓ Turned ON');
    } else if (command === 'off') {
      await device.turnOff();
      console.log('✓ Turned OFF');
    } else if (command.startsWith('temp:')) {
      const temp = parseInt(command.split(':')[1]);
      await device.modifyOperation({ temperature: temp });
      console.log(`✓ Set temperature to ${temp}°C`);
    } else if (command === 'cool') {
      await device.modifyOperation({ acMode: 'COOL' });
      console.log('✓ Set mode to COOL');
    } else if (command === 'heat') {
      await device.modifyOperation({ acMode: 'HEAT' });
      console.log('✓ Set mode to HEAT');
    } else if (command === 'fan') {
      await device.modifyOperation({ acMode: 'FAN' });
      console.log('✓ Set mode to FAN');
    } else if (command === 'dry') {
      await device.modifyOperation({ acMode: 'DRY' });
      console.log('✓ Set mode to DRY');
    } else {
      throw new Error(`Unknown command: ${command}`);
    }

    console.log('\nStep 3: Verifying new status...');
    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
    await device.fetchStatus();
    const afterStatus = device.getStatus();
    console.log('✓ New status:');
    console.log(`  Power: ${afterStatus.isOn ? 'ON' : 'OFF'}`);
    console.log(`  Mode: ${afterStatus.acMode}`);
    console.log(`  Temp: ${afterStatus.targetTemperature}°C`);
    console.log(`  Fan: ${afterStatus.fanSpeed}\n`);

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Command sent successfully!');
    console.log('Check your AC to verify the change.');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('\nStack:');
    console.error(error.stack);
    process.exit(1);
  }
}

const args = process.argv.slice(2);

if (args.length !== 4) {
  console.log('Usage: node test-command.js <IMEI> <TOKEN> <AC_ID> <COMMAND>');
  console.log('');
  console.log('Commands:');
  console.log('  on          - Turn AC on');
  console.log('  off         - Turn AC off');
  console.log('  temp:24     - Set temperature to 24°C');
  console.log('  cool        - Set mode to COOL');
  console.log('  heat        - Set mode to HEAT');
  console.log('  fan         - Set mode to FAN');
  console.log('  dry         - Set mode to DRY');
  console.log('');
  console.log('Example:');
  console.log('  node test-command.js 2b95000012345678 your-token 271367 temp:22');
  process.exit(1);
}

testCommand(args[0], args[1], args[2], args[3]).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
