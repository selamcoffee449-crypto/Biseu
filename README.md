# Telegram Bingo Bot

A 75-ball Bingo bot for Telegram, deployable on Railway.

## Features
- 75-ball Bingo game
- Multiple players (up to 63)
- Unique bingo cards for each player
- Balance system (100 ETB starting)
- Admin commands for number calling
- Automatic winner detection

## Commands
- `/start` - Welcome message
- `/newgame` - Create new game (admin only)
- `/join` - Join current game (5 ETB)
- `/mycard` - View your bingo card
- `/call [number]` - Call a number (admin only)
- `/status` - Game status
- `/balance` - Check balance

## Deployment on Railway

1. Fork this repository
2. Create a Telegram bot via @BotFather
3. Deploy on Railway
4. Add BOT_TOKEN environment variable
5. Add ADMIN_ID environment variable