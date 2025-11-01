@echo off
chcp 65001 >nul
echo ============================================
echo    Intelligenter - Installation
echo ============================================

if not exist .env (
    echo Creating .env file...
    copy .env.example .env
    echo.
    echo IMPORTANT: Edit .env and add your API keys!
    pause
)

@REM echo.
@REM echo Installing dependencies...
@REM call npm install

echo.
echo Building Docker images...
docker-compose build

echo.
echo Starting services...
docker-compose up -d

echo.
echo Waiting for services...
timeout /t 15 /nobreak >nul

echo.
echo Checking health...
curl -s http://localhost:3000/health

echo.
echo ============================================
echo Installation complete!
echo API: http://localhost:3000
echo ============================================
pause