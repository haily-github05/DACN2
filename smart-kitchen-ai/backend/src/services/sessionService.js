// Backend: Phiên đăng nhập có chữ ký để kiểm tra quyền xem bài cá nhân.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { requireAppSession, appUser } = require("./appSession");
function sessionSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const file = path.join(__dirname, "../../.session-secret");
  try { return fs.readFileSync(file, "utf8").trim(); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    const key = crypto.randomBytes(32).toString("hex");
    try { fs.writeFileSync(file, key, { flag: "wx", mode: 0o600 }); return key; }
    catch (writeError) { if (writeError.code === "EEXIST") return fs.readFileSync(file, "utf8").trim(); throw writeError; }
  }
}
const secret = sessionSecret();
function sign(payload) { return crypto.createHmac("sha256", secret).update(payload).digest("base64url"); }
function createToken(userId) {
  const payload=Buffer.from(JSON.stringify({sub:Number(userId),exp:Date.now()+30*86400000})).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
function tokenUser(req) {
  const appId = appUser(req);
  if (appId) return appId;
  const header=req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
  const token=header.slice(7);
  const [payload,signature,...extra]=token.split(".");
  if(!payload || !signature || extra.length) return null;
  const expected=Buffer.from(sign(payload)), actual=Buffer.from(signature);
  if(expected.length!==actual.length || !crypto.timingSafeEqual(expected,actual)) return null;
  try {
    const data=JSON.parse(Buffer.from(payload,"base64url").toString());
    return Number.isSafeInteger(data.sub) && data.sub>0 && data.exp>Date.now() ? data.sub : null;
  } catch {return null;}
}
function requirePostUser(req,res,next) {
  const legacyUserId=tokenUser(req);
  const verifyUser = (userId) => {
    if(userId!==Number(req.params.userId)) return res.status(403).json({success:false,message:"Không có quyền truy cập tài khoản này."});
    req.authenticatedUserId=userId;
    return next();
  };
  if(legacyUserId) return verifyUser(legacyUserId);
  return requireAppSession(req,res,()=>verifyUser(res.locals.userId));
}
module.exports={createToken,tokenUser,requirePostUser};
