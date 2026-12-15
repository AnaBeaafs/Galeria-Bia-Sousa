const crypto = require("crypto");

module.exports = function (req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  var privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    res.status(500).json({
      error: "Falta a variável IMAGEKIT_PRIVATE_KEY na Vercel. Private key, não a public."
    });
    return;
  }

  var token = crypto.randomBytes(16).toString("hex");
  var expire = Math.floor(Date.now() / 1000) + 60 * 30;
  var signature = crypto
    .createHmac("sha1", privateKey)
    .update(token + expire)
    .digest("hex");

  res.status(200).json({ token: token, expire: expire, signature: signature });
};
