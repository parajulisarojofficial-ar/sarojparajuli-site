const sitemapHandler = require('./_lib/seo/sitemap');
const newsSitemapHandler = require('./_lib/seo/news-sitemap');
const llmsHandler = require('./_lib/seo/llms');
const rssHandler = require('./_lib/seo/rss');
const blogsArchiveHandler = require('./_lib/seo/blogs-archive');

module.exports = async (req, res) => {
  const route = String((req.query && req.query.route) || '').toLowerCase().trim();

  switch (route) {
    case 'sitemap':
      return sitemapHandler(req, res);
    case 'news-sitemap':
      return newsSitemapHandler(req, res);
    case 'llms':
      return llmsHandler(req, res);
    case 'rss':
      return rssHandler(req, res);
    case 'blogs-archive':
      return blogsArchiveHandler(req, res);
    default:
      return res.status(404).send('Not Found');
  }
};
