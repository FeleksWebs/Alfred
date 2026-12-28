'use strict';
alfred.on('state', v => { document.getElementById('n').textContent = v.n; document.getElementById('t').textContent = v.name; });
Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).catch(() => {}).then(() => alfred.send('ready'));
