#!/bin/bash

# Electra Smart AC Homey App - Installation Script
# This script automates the installation process

set -e

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Electra Smart AC - Homey App Installer"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check Node.js
echo "Checking Node.js installation..."
if ! command -v node &>/dev/null; then
  echo "❌ Node.js is not installed!"
  echo "Please install Node.js 16 or higher from https://nodejs.org"
  exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
  echo "❌ Node.js version is too old (found v$NODE_VERSION, need v16+)"
  echo "Please upgrade Node.js from https://nodejs.org"
  exit 1
fi

echo "✓ Node.js $(node -v) found"
echo ""

# Check npm
echo "Checking npm installation..."
if ! command -v npm &>/dev/null; then
  echo "❌ npm is not installed!"
  exit 1
fi
echo "✓ npm $(npm -v) found"
echo ""

# Check Homey CLI
echo "Checking Homey CLI..."
if ! command -v homey &>/dev/null; then
  echo "⚠ Homey CLI not found. Installing..."
  npm install -g homey
  echo "✓ Homey CLI installed"
else
  echo "✓ Homey CLI found"
fi
echo ""

# Check Homey login
echo "Checking Homey authentication..."
if ! homey whoami &>/dev/null; then
  echo "⚠ Not logged into Homey. Please login..."
  homey login
else
  HOMEY_USER=$(homey whoami 2>&1)
  echo "✓ Logged in as: $HOMEY_USER"
fi
echo ""

# Install dependencies
echo "Installing app dependencies..."
npm install
echo "✓ Dependencies installed"
echo ""

# Build app manifest
echo "Building app manifest..."
if command -v homey &>/dev/null; then
  homey app build
  echo "✓ App manifest built"
else
  echo "⚠ Skipping manifest build (Homey CLI not available)"
fi
echo ""

# Validate app
echo "Validating app..."
if homey app validate; then
  echo "✓ App validation passed"
else
  echo "⚠ App validation had warnings (this is usually okay)"
fi
echo ""

# Ask if user wants to install now
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
read -p "Install app to Homey now? (y/n) " -n 1 -r
echo ""
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
  echo "Installing app to Homey..."
  homey app install
  echo ""
  echo "✓ App installed successfully!"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "  Next Steps:"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo ""
  echo "1. Get your IMEI and Token:"
  echo "   pip install electrasmart"
  echo "   electrasmart-auth <phone-number>"
  echo ""
  echo "2. Add your AC device in the Homey app:"
  echo "   Devices → Add Device → Electra Smart AC"
  echo ""
  echo "3. Test your credentials (optional):"
  echo "   node test-credentials.js <IMEI> <TOKEN>"
  echo ""
  echo "For more help, see:"
  echo "  • QUICKSTART.md - Fast 5-minute guide"
  echo "  • SETUP.md - Detailed setup instructions"
  echo "  • README.md - Full documentation"
  echo ""
else
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "  Installation Ready"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo ""
  echo "To install later, run:"
  echo "  homey app install"
  echo ""
  echo "Or to run in development mode:"
  echo "  homey app run"
  echo ""
fi

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
