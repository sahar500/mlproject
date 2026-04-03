const jwt = require("jsonwebtoken");

function getBearerToken(req) {
	const header = req.headers.authorization;
	if (!header || typeof header !== "string") return null;
	const [scheme, token] = header.split(" ");
	if (scheme !== "Bearer" || !token) return null;
	return token;
}

exports.requireAuth = (req, res, next) => {
	const token = getBearerToken(req);
	if (!token) {
		return res.status(401).json({ message: "Missing Bearer token" });
	}

	const secret = process.env.JWT_SECRET;
	if (!secret) {
		return res.status(500).json({ message: "Server misconfigured: JWT_SECRET not set" });
	}

	try {
		const payload = jwt.verify(token, secret);
		req.user = payload;
		return next();
	} catch {
		return res.status(401).json({ message: "Invalid or expired token" });
	}
};

exports.requireRole = (...roles) => {
	const allowed = new Set(roles.flat().filter(Boolean));

	return (req, res, next) => {
		const role = req.user?.role;
		if (!role) return res.status(403).json({ message: "Forbidden" });
		if (!allowed.has(role)) return res.status(403).json({ message: "Forbidden" });
		return next();
	};
};

