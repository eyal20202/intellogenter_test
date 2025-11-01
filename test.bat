@echo off
chcp 65001 >nul
echo ============================================
echo    Testing Intelligenter
echo ============================================

echo.
echo 1. Health Check...
curl -s http://localhost:3000/health
echo.

echo.
echo 2. Testing GET...
curl -s "http://localhost:3000/get?domain=google.com"
echo.

echo.
echo 3. Testing POST...
curl -s -X POST http://localhost:3000/post -H "Content-Type: application/json" -d "{\"domain\":\"example.com\"}"
echo.

echo.
echo ============================================
pause