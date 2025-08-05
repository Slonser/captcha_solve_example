
const parsedSearch = new URLSearchParams(window.location.search);

const siteKey = parsedSearch.get('siteKey');
const action = parsedSearch.get('action');
const channelId = parsedSearch.get('channelId');
const ws_url = parsedSearch.get('ws_url');
window.ws = new WebSocket(ws_url);


ws.onmessage = function(event) {
    console.log(event);
}
ws.onopen = function() {
    ws.send(JSON.stringify({
        type: 'join_channel',
        channelId: channelId
    }));
    console.log('Connected to WebSocket');
}
ws.onerror = function(event) {
    console.log('WebSocket error:', event);
}
ws.onclose = function() {
    console.log('WebSocket closed');
}
// join channel


const script_url = 'https://www.google.com/recaptcha/api.js?render=' + siteKey;
const script = document.createElement('script');
script.src = script_url;
document.head.appendChild(script);

script.onload = function() {
    grecaptcha.ready(function() {
        grecaptcha.execute(siteKey, {action: action}).then(function(token) {
            ws.send(JSON.stringify({
                type: 'captcha_result',
                result: token
            }));
        });
    });
}