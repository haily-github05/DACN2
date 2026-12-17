const { requirePostUser } = require('./sessionService');

module.exports = function protectUserRoutes(app) {
  app.use('/uploads/pantry', (req, res, next) => {
    const owner = /^\/(\d+)_[a-f0-9-]+\.(?:jpg|png|webp)$/i.exec(req.path);
    if (!owner) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store');
    req.params.userId = owner[1];
    return requirePostUser(req,res,next);
  });
  app.use(['/api/pantry/:userId', '/api/users/:userId', '/api/home/:userId',
    '/api/profile/:userId', '/api/kitchen/:userId'], (req, res, next) => {
    // Public catalog names share the path segment normally occupied by the ID.
    if (/^\/api\/kitchen\/(public-ingredients|public-recipes|public-posts|post-categories)$/i.test(req.baseUrl)
        && ['GET', 'HEAD'].includes(req.method)) return next();
    return requirePostUser(req, res, next);
  });
};
