const https = require('https');
https.get('https://api.github.com/repos/DavidHDev/react-bits/git/trees/main?recursive=1', {headers: {'User-Agent': 'node.js'}}, (res) => {
  let data = '';
  res.on('data', (c) => data += c);
  res.on('end', () => {
    const paths = JSON.parse(data).tree.map(t => t.path).filter(p => p.includes('LineWaves'));
    console.log(paths);
  });
});
