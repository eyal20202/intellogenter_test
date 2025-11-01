@echo off
chcp 65001 >nul
echo Starting Intelligenter...
docker-compose up -d
echo.
echo Services started!
echo API: http://localhost:3000
pause