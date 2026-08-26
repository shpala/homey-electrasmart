# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Homey Pro app that integrates Electra Smart air conditioner units with the Athom Homey platform. The app communicates with the Electra cloud API to control AC units and monitor their status.

## Development Commands

### Building and Running
```bash
# Install dependencies
npm install

# Build the app (compiles manifest from .homeycompose)
homey app build

# Validate the app structure and configuration
homey app validate

# Install/run the app on your Homey device
homey app install

# Run from this working copy and stream its logs (this is how you get logs -
# there is no `homey app log` command in CLI 4.x). Requires a running Docker
# daemon: the app runs in a local container while holding a devkit session on
# the Homey, which temporarily takes over from the installed app. It does NOT
# watch files - restart it to pick up code changes.
homey app run
```

### Testing and Credentials
```bash
# Get IMEI and Token using phone number OTP (interactive)
node get-credentials.js 0524001234

# Test existing credentials
node test-credentials.js <IMEI> <TOKEN>

# Debug status fetching
node debug-status.js

# Test command sending
node test-command.js
```

## Architecture

### Core Components

**lib/ElectraAPI.js** - Low-level API client
- Handles all HTTP communication with Electra cloud service (`https://app.ecpiot.co.il/mobile/mobilecommand`)
- Manages session IDs (SID) generation and renewal
- Implements OTP authentication flow (sendOtpRequest, verifyOtp)
- Key methods: `post()`, `generateSid()`, `getDevices()`, `getLastTelemetry()`, `sendCommand()`

**lib/ElectraDevice.js** - Device abstraction layer
- Manages a single AC unit with automatic SID renewal
- Implements retry logic with `_postWithSidCheck()` - retries with fresh SID on API errors
- Fetches device status and parses telemetry data
- Intelligent temperature sensor selection: I_RAT → I_CALC_AT → I_RCT (with validation -5°C to 42°C)
- Handles device model detection (ON/OFF flag vs standby mode)
- State management: stores last known settings to restore when turning device on

**drivers/electra-ac/driver.js** - Pairing flow controller
- Implements two authentication methods: phone number (OTP) and IMEI/Token
- Session handlers manage the pairing wizard steps
- OTP flow: send_otp → otp_entered → verify → list_devices
- Stores credentials (imei, token) in device store

**drivers/electra-ac/device.js** - Device instance controller
- Extends Homey.Device
- Registers capability listeners for user interactions (onoff, target_temperature, ac_mode, fan_speed)
- Polls device status every 30 seconds via `updateStatus()`
- Updates Homey capabilities based on fetched status
- Manages device availability state

**app.js** - Main app class (minimal, just extends Homey.App)

### Custom Capabilities

Defined in app.json:

- **ac_mode** - Enum: COOL, HEAT, FAN, DRY, AUTO, STBY (standby)
- **fan_speed** - Enum: LOW, MED, HIGH, AUTO

### Authentication Flow

1. **Phone Number (OTP)**:
   - User enters phone → `sendOtpRequest()` generates IMEI
   - User receives SMS with 4-digit code
   - User enters code → `verifyOtp()` returns IMEI + Token
   - Credentials stored in device store

2. **Manual Credentials**:
   - User provides IMEI (format: `2b950000xxxxxxxx`) and Token
   - `generateSid()` validates credentials
   - Credentials stored in device store

### API Communication Pattern

All API calls follow this pattern:
1. Ensure SID is fresh (< 60 seconds old)
2. Send command with SID
3. On failure, check if error is `RENEW_SID_AND_RETRY`
4. If yes, force SID renewal and retry once

Session management:
- SIDs are cached per device
- Minimum 60 seconds between SID updates (`MIN_TIME_BETWEEN_SID_UPDATES`)
- SIDs auto-renewed on API errors

### Device Status Updates

Status polling (every 30s):
1. `fetchStatus()` - calls `getLastTelemetry()` API
2. Parses response to extract AC state
3. Updates Homey capabilities (onoff, temperature, mode, fan)
4. Sets device available/unavailable based on success

Temperature reading priority:
- I_RAT (room air temperature) - preferred
- I_CALC_AT (calculated air temperature) - fallback
- I_RCT (remote control temperature) - last resort

### State Management

The device stores the last known AC settings (mode, temperature, fan speed). When turning the device ON:
- If device was in STBY mode: restores last settings
- Otherwise: uses current settings

When turning OFF:
- Stores current settings before switching to STBY or OFF

## Platform Compatibility

The app supports both:
- **Homey Pro (local)** - runs on local hardware
- **Homey Cloud** - runs in Athom's cloud

Both platforms are declared in app.json under `"platforms": ["local", "cloud"]`.

## Important Notes

- The app uses Homey SDK v3 (`"sdk": 3`)
- Minimum Homey version: 5.0.0
- Node.js minimum version: 16.0.0
- Temperature range: 16-30°C (configured in app.json)
- The Electra API uses Android mock data for device identification
- All API communication is JSON over HTTPS

## File Structure Reference

```
drivers/electra-ac/
├── driver.js           - Pairing logic
├── device.js          - Device instance logic
└── pair/              - Custom pairing HTML views
    ├── auth_method.html
    ├── phone_number.html
    └── otp_code.html

lib/
├── ElectraAPI.js      - API client (low-level)
└── ElectraDevice.js   - Device wrapper (high-level)

locales/               - Translations (en.json)
assets/                - App icons
```
