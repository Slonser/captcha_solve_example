# RECAPTCHA v3 Simple Auto Solve

## Quick Start

1. Include `csrf.js` and run:

```javascript
var token = await getToken(
    "6LebI5orAAAAAMb7nt26YY_captchaSiteKey",
    "submit",
    "ws://your_domain:8085", 
    "https://attacked_domain.com"
);
```

2. You will get a message on Discord, click the link and execute the attached script in the debug console.