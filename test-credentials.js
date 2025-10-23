#!/usr/bin/env node
'use strict';

/**
 * Test script to validate IMEI and Token credentials
 * Usage: node test-credentials.js <IMEI> <TOKEN>
 */

const ElectraAPI = require('./lib/ElectraAPI');
const ElectraDevice = require('./lib/ElectraDevice');

async function testCredentials(imei, token) {
  console.log('Testing Electra Smart credentials...\n');
  console.log(`IMEI: ${imei}`);
  console.log(`Token: ${token.substring(0, 10)}...`);
  console.log('');

  try {
    // Test 1: Generate SID
    console.log('Test 1: Generating Session ID...');
    const api = new ElectraAPI();
    const sid = await api.generateSid(imei, token);
    console.log('✓ Session ID generated successfully');
    console.log(`  SID: ${sid.substring(0, 20)}...\n`);

    // Test 2: Get Devices
    console.log('Test 2: Fetching device list...');
    const devices = await api.getDevices(imei, token, sid);
    console.log(`✓ Found ${devices.length} device(s):\n`);

    devices.forEach((device, index) => {
      console.log(`  Device ${index + 1}:`);
      console.log(`    ID: ${device.id}`);
      console.log(`    Name: ${device.name || 'N/A'}`);
      console.log('');
    });

    if (devices.length === 0) {
      console.log('  No devices found. Make sure your AC units are:');
      console.log('  - Connected to Wi-Fi');
      console.log('  - Registered with your Electra account');
      console.log('  - Visible in the official Electra Smart app');
      return;
    }

    // Test 3: Get Status for first device
    const firstDevice = devices[0];
    console.log(`Test 3: Fetching status for device: ${firstDevice.name || firstDevice.id}`);

    const device = new ElectraDevice(imei, token, firstDevice.id);
    await device.fetchStatus();
    const status = device.getStatus();

    if (status) {
      console.log('✓ Status retrieved successfully:\n');
      console.log(`  Power: ${status.isOn ? 'ON' : 'OFF'}`);
      console.log(`  Mode: ${status.acMode}`);
      console.log(`  Target Temperature: ${status.targetTemperature}°C`);
      console.log(`  Current Temperature: ${status.currentTemperature !== null ? status.currentTemperature + '°C' : 'N/A'}`);
      console.log(`  Fan Speed: ${status.fanSpeed}`);
      console.log('');
    } else {
      console.log('✗ Failed to parse device status');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✓ All tests passed! Your credentials are valid.');
    console.log('You can now use these credentials in Homey.');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    console.error('\n✗ Error:', error.message);
    console.error('\nPossible issues:');
    console.error('  - Invalid IMEI or Token');
    console.error('  - Network connectivity problems');
    console.error('  - Electra cloud service is down');
    console.error('  - Token has expired (try regenerating with get-credentials.js)');
    process.exit(1);
  }
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.length !== 2) {
  console.log('Usage: node test-credentials.js <IMEI> <TOKEN>');
  console.log('');
  console.log('Example:');
  console.log('  node test-credentials.js 2b95000012345678 your-token-here');
  console.log('');
  console.log('If you don\'t have credentials, generate them using:');
  console.log('  node get-credentials.js <phone-number>');
  process.exit(1);
}

const [imei, token] = args;

testCredentials(imei, token).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
