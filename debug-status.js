#!/usr/bin/env node
'use strict';

/**
 * Debug script to test status retrieval
 * Usage: node debug-status.js <IMEI> <TOKEN> <AC_ID>
 */

const ElectraAPI = require('./lib/ElectraAPI');
const ElectraDevice = require('./lib/ElectraDevice');

async function debugStatus(imei, token, acId) {
  console.log('🔍 Debug: Testing Electra AC status retrieval\n');
  console.log('Credentials:');
  console.log(`  IMEI: ${imei}`);
  console.log(`  Token: ${token.substring(0, 10)}...`);
  console.log(`  AC ID: ${acId}\n`);

  try {
    // Test 1: Create device
    console.log('✓ Step 1: Creating ElectraDevice...');
    const device = new ElectraDevice(imei, token, acId);
    console.log('✓ Device created\n');

    // Test 2: Fetch status
    console.log('✓ Step 2: Fetching status from API...');
    const rawStatus = await device.fetchStatus();
    console.log('✓ Status fetched\n');

    // Test 3: Show raw status
    console.log('📊 Raw Status Data:');
    console.log(JSON.stringify(rawStatus, null, 2));
    console.log('');

    // Test 4: Parse status
    console.log('✓ Step 3: Parsing status...');
    const parsedStatus = device.getStatus();
    console.log('✓ Status parsed\n');

    // Test 5: Show parsed status
    console.log('📋 Parsed Status:');
    console.log(`  Power: ${parsedStatus.isOn ? 'ON' : 'OFF'}`);
    console.log(`  AC Mode: ${parsedStatus.acMode}`);
    console.log(`  Target Temp: ${parsedStatus.targetTemperature}°C`);
    console.log(`  Current Temp: ${parsedStatus.currentTemperature !== null ? parsedStatus.currentTemperature + '°C' : 'N/A'}`);
    console.log(`  Fan Speed: ${parsedStatus.fanSpeed}`);
    console.log(`  Shabat: ${parsedStatus.shabat}`);
    console.log(`  Sleep: ${parsedStatus.sleep}`);
    console.log(`  iFeel: ${parsedStatus.ifeel}`);
    console.log('');

    // Test 6: Check temperature sensors
    console.log('🌡️  Temperature Sensor Analysis:');
    if (rawStatus.DIAG_L2) {
      console.log('  Available sensors in DIAG_L2:');
      ['I_RAT', 'I_CALC_AT', 'I_RCT'].forEach(sensor => {
        if (rawStatus.DIAG_L2[sensor] !== undefined) {
          const temp = parseFloat(rawStatus.DIAG_L2[sensor]);
          const valid = !isNaN(temp) && temp >= -5 && temp <= 42;
          console.log(`    ${sensor}: ${rawStatus.DIAG_L2[sensor]} ${valid ? '✓ valid' : '✗ invalid'}`);
        } else {
          console.log(`    ${sensor}: (not present)`);
        }
      });
    } else {
      console.log('  ⚠️  DIAG_L2 section not found in status');
    }
    console.log('');

    // Test 7: Check model detection
    console.log('🔧 Model Detection:');
    console.log(`  Has ON/OFF flag: ${device._model?.hasOnOffFlag ? 'Yes' : 'No'}`);
    console.log('');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ All tests passed!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('\nStack trace:');
    console.error(error.stack);
    process.exit(1);
  }
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.length !== 3) {
  console.log('Usage: node debug-status.js <IMEI> <TOKEN> <AC_ID>');
  console.log('');
  console.log('Example:');
  console.log('  node debug-status.js 2b95000012345678 your-token-here 12345');
  process.exit(1);
}

const [imei, token, acId] = args;

debugStatus(imei, token, acId).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
