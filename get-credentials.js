#!/usr/bin/env node
'use strict';

/**
 * Get Electra Smart credentials via phone number OTP authentication
 * Usage: node get-credentials.js <PHONE_NUMBER>
 *
 * The script will:
 * 1. Send an OTP to your phone
 * 2. Wait for you to enter the OTP code
 * 3. Verify the OTP and retrieve your credentials
 */

const ElectraAPI = require('./lib/ElectraAPI');
const readline = require('readline');

function promptForOtp(phone) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    rl.question(`Please enter the 4-digit OTP code received at ${phone}: `, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function getCredentials(phone) {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  Electra Smart - Get Credentials');
  console.log('═══════════════════════════════════════════════════════════\n');
  console.log(`📱 Phone: ${phone}\n`);

  try {
    const api = new ElectraAPI();

    // Step 1: Send OTP
    console.log('Step 1: Sending OTP request...');
    const imei = await api.sendOtpRequest(phone);
    console.log('✅ OTP sent successfully!');
    console.log(`📋 IMEI generated: ${imei}\n`);
    console.log('📱 Check your phone for the SMS with a 4-digit OTP code\n');

    // Step 2: Wait for user to enter OTP
    const otp = await promptForOtp(phone);
    console.log('');

    // Step 3: Verify OTP
    console.log('Step 2: Verifying OTP...');
    const credentials = await api.verifyOtp(imei, phone, otp);
    console.log('✅ OTP verified successfully!\n');

    console.log('═══════════════════════════════════════════════════════════');
    console.log('  Your Credentials');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log(`  IMEI:  ${credentials.imei}`);
    console.log(`  Token: ${credentials.token}\n`);
    console.log('💾 Save these credentials securely!\n');

    // Step 4: Test the credentials
    console.log('Step 3: Testing credentials...');
    const sid = await api.generateSid(credentials.imei, credentials.token);
    console.log('✓ Credentials are valid!\n');

    // Step 5: Fetch device list
    console.log('Step 4: Fetching device list...');
    const devices = await api.getDevices(credentials.imei, credentials.token, sid);
    console.log(`✓ Found ${devices.length} device(s):\n`);

    if (devices.length > 0) {
      devices.forEach((device, index) => {
        console.log(`  ${index + 1}. ${device.name || 'Unnamed AC'} (ID: ${device.id})`);
      });
      console.log('');
    } else {
      console.log('  No devices found. Make sure your AC units are:');
      console.log('  - Connected to Wi-Fi');
      console.log('  - Registered with your Electra account\n');
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('  You can now use these credentials in Homey:');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log('1. Open Homey app');
    console.log('2. Go to Devices → Add Device');
    console.log('3. Select "Electra Smart AC"');
    console.log('4. Choose "IMEI & Token" method');
    console.log('5. Enter your credentials:\n');
    console.log(`   IMEI:  ${credentials.imei}`);
    console.log(`   Token: ${credentials.token}\n`);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('\nPossible issues:');
    console.error('  - Phone number not registered with Electra Smart');
    console.error('  - Invalid phone number format (should be 10 digits starting with 05)');
    console.error('  - Wrong OTP code');
    console.error('  - OTP expired (usually valid for 5-10 minutes)');
    console.error('  - Network connectivity problems');
    console.error('  - Electra cloud service is temporarily down\n');
    process.exit(1);
  }
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.length !== 1) {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  Electra Smart - Get Credentials');
  console.log('═══════════════════════════════════════════════════════════\n');
  console.log('Usage: node get-credentials.js <PHONE_NUMBER>\n');
  console.log('Example:');
  console.log('  node get-credentials.js 0524001234\n');
  console.log('The script will send an OTP to your phone and wait for you');
  console.log('to enter the code interactively.\n');
  process.exit(1);
}

const phone = args[0];

// Run the interactive credential flow
getCredentials(phone).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
