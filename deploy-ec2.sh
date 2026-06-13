#!/bin/bash

# GeBIZ Alert System - EC2 Deployment Script
# Usage: ./deploy-ec2.sh

set -e

echo "╔═══════════════════════════════════════════════════╗"
echo "║   GeBIZ Alert System - EC2 Deployment            ║"
echo "╚═══════════════════════════════════════════════════╝"
echo ""

# Check if we're on EC2
if [ ! -f ~/.ssh/authorized_keys ]; then
    echo "⚠️  This script is designed to run on EC2"
    echo "Please SSH into your EC2 instance first"
    exit 1
fi

echo "📦 Step 1: Installing system dependencies..."
sudo apt-get update -qq
sudo apt-get install -y libgbm-dev libasound2-dev

echo ""
echo "📦 Step 2: Installing Node.js dependencies..."
npm install

echo ""
echo "🎭 Step 3: Installing Playwright Chromium..."
npx playwright install chromium

echo ""
echo "📝 Step 4: Setting up environment file..."
if [ ! -f .env ]; then
    cp .env.example .env
    echo "✅ Created .env file from template"
    echo "⚠️  Please edit .env and add your credentials:"
    echo "   nano .env"
    echo ""
    echo "Required variables:"
    echo "  - SUPABASE_URL"
    echo "  - SUPABASE_SERVICE_KEY"
    echo "  - WHATSAPP_API_TOKEN"
    echo "  - WHATSAPP_PHONE_NUMBER_ID"
    echo "  - WHATSAPP_RECIPIENT_NUMBER"
    echo ""
    read -p "Press Enter after you've edited .env..."
else
    echo "✅ .env file already exists"
fi

echo ""
echo "🧪 Step 5: Testing configuration..."
node index.js test || {
    echo "❌ Test failed. Please check your .env configuration"
    exit 1
}

echo ""
echo "🔧 Step 6: Setting up PM2..."
# Install PM2 globally if not installed
if ! command -v pm2 &> /dev/null; then
    echo "Installing PM2..."
    npm install -g pm2
fi

# Stop existing process if running
pm2 delete gebiz-alert 2>/dev/null || true

# Start the process
pm2 start index.js --name gebiz-alert

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup | tail -n 1 > /tmp/pm2-startup.sh
sudo bash /tmp/pm2-startup.sh

echo ""
echo "╔═══════════════════════════════════════════════════╗"
echo "║   ✅ Deployment Complete!                         ║"
echo "╚═══════════════════════════════════════════════════╝"
echo ""
echo "📊 View logs: pm2 logs gebiz-alert"
echo "🔄 Restart: pm2 restart gebiz-alert"
echo "⏹️  Stop: pm2 stop gebiz-alert"
echo "📋 List: pm2 list"
echo ""
echo "🎉 GeBIZ Alert System is now running!"
