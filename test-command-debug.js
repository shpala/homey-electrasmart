#!/usr/bin/env node
'use strict';

/**
 * Debug command sending - shows exactly what's sent
 */

const ElectraAPI = require('./lib/ElectraAPI');
const ElectraDevice = require('./lib/ElectraDevice');

async function debugCommand(imei, token, acId) {
  console.log('🔍 Debug: Command Sending\n');

  try {
    const device = new ElectraDevice(imei, token, acId);

    console.log('Step 1: Fetching current status...');
    await device.fetchStatus();
    const status = device.getStatus();

    console.log('Current OPER data:');
    console.log(JSON.stringify(device._status.OPER.OPER, null, 2));
    console.log('');

    console.log('Step 2: Preparing command to change temp to 22°C...');

    // Manually build the command like modifyOperation does
    const oper = { ...device._status.OPER.OPER };

    console.log('Before modification:');
    console.log(`  SPT: ${oper.SPT} (type: ${typeof oper.SPT})`);

    // Change temperature
    const currentSpt = device._status.OPER.OPER.SPT;
    oper.SPT = typeof currentSpt === 'number'
      ? Math.round(22)
      : String(Math.round(22));

    oper.AC_STSRC = 'WI-FI';

    console.log('After modification:');
    console.log(`  SPT: ${oper.SPT} (type: ${typeof oper.SPT})`);
    console.log('');

    const commandData = { OPER: { OPER: oper } };

    console.log('Full command that will be sent:');
    console.log(JSON.stringify(commandData, null, 2));
    console.log('');

    console.log('Step 3: Sending command...');
    await device.modifyOperation({ temperature: 22 });
    console.log('✓ Command sent\n');

    console.log('Step 4: Fetching new status...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    await device.fetchStatus();
    const newStatus = device.getStatus();

    console.log('New OPER data:');
    console.log(JSON.stringify(device._status.OPER.OPER, null, 2));
    console.log('');

    console.log(`Temperature changed: ${status.targetTemperature}°C → ${newStatus.targetTemperature}°C`);

    if (newStatus.targetTemperature === 22) {
      console.log('✅ SUCCESS: Temperature changed!');
    } else {
      console.log('⚠️  WARNING: Temperature did not change in status');
      console.log('   This might mean:');
      console.log('   - Command was rejected by AC');
      console.log('   - Wrong command format');
      console.log('   - Status not updated yet (try checking physical AC)');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

const args = process.argv.slice(2);

if (args.length !== 3) {
  console.log('Usage: node test-command-debug.js <IMEI> <TOKEN> <AC_ID>');
  process.exit(1);
}

debugCommand(args[0], args[1], args[2]).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
