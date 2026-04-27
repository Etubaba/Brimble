const http = require("http");

const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(`
    <!DOCTYPE html>
    <html>
      <head><title>Shipyard Sample App</title></head>
      <body>
        <h1>Hello from Shipyard!</h1>
        <p>Deployed via <strong>Railpack + Docker</strong>.</p>
        <p>Served at: <code>${new Date().toISOString()}</code></p>
      </body>
    </html>
  `);
});

server.listen(PORT, () => {
  console.log(`Sample app listening on port ${PORT}`);
});
