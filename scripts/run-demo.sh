#!/bin/bash
# TrustLine Demo Runner
# Runs both the funded and underfunded agent demo paths back-to-back.
# Usage: ./scripts/run-demo.sh

set -e

echo "=================================================="
echo "  TrustLine — Full Demo Run"
echo "  $(date)"
echo "=================================================="
echo ""

# Check if backend is running
if ! curl -s http://localhost:3001/health > /dev/null 2>&1; then
  echo "⚠️  Backend not running. Starting it..."
  cd backend && npm run dev &
  BACKEND_PID=$!
  sleep 3
  cd ..
fi

echo ""
echo "══════════════════════════════════════════════════"
echo "  DEMO 1: UNDERFUNDED AGENT (should fail)"
echo "══════════════════════════════════════════════════"
echo ""

DEMO_MODE=underfunded npx tsx agent/run-demo-call.ts

sleep 2

echo ""
echo "══════════════════════════════════════════════════"
echo "  DEMO 2: FUNDED AGENT (should succeed)"
echo "══════════════════════════════════════════════════"
echo ""

DEMO_MODE=funded npx tsx agent/run-demo-call.ts

echo ""
echo "=================================================="
echo "  Demo complete. Check the terminal output above."
echo "=================================================="

# Kill backend if we started it
if [ ! -z "$BACKEND_PID" ]; then
  kill $BACKEND_PID 2>/dev/null || true
fi
