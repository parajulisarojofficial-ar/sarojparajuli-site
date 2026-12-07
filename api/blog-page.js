if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { renderBlogHtmlPage, renderNotFoundPage } = require('./_lib/blog-renderer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }

  const rawSlug = (req.query && req.query.slug) || '';
  const slug = String(rawSlug)
    .replace(/\.html$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .trim()
    .slice(0, 200);

  const RESERVED_SLUGS = new Set(['blog_template', 'readme']);
  if (!slug || RESERVED_SLUGS.has(slug.toLowerCase())) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(404).send(renderNotFoundPage(''));
  }

  // If a handcrafted standalone static HTML file exists in blogs/, verify path containment before serving
  const blogsRoot = path.resolve(process.cwd(), 'blogs');
  const staticFilePath = path.resolve(blogsRoot, `${slug}.html`);
  if (staticFilePath.startsWith(blogsRoot + path.sep) && fs.existsSync(staticFilePath)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Link', `<https://sarojparajuli.com.np/blogs/${encodeURIComponent(slug)}>; rel="canonical"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(fs.readFileSync(staticFilePath, 'utf8'));
  }

  try {
    let blog = null;

    if (supabase) {
      const { data, error } = await supabase
        .from('blogs')
        .select('id, title, slug, category, cover_image, excerpt, content, blog_type, preferred_section, post_kind, read_time, tags, sources, digest_date, is_automated, editorial_meta, created_at, updated_at')
        .eq('slug', slug)
        .eq('is_published', true)
        .maybeSingle();

      if (!error && data) {
        blog = data;
      }
    }

    // Fallback to local default_content.json if not found in Supabase
    if (!blog) {
      const localPath = path.join(process.cwd(), 'data', 'default_content.json');
      if (fs.existsSync(localPath)) {
        const localData = JSON.parse(fs.readFileSync(localPath, 'utf8'));
        const localPost = Array.isArray(localData.posts)
          ? localData.posts.find((p) => p && String(p.slug || '').toLowerCase() === slug.toLowerCase())
          : null;
        if (localPost) {
          blog = {
            ...localPost,
            content: localPost.content || localPost.body || localPost.summary || '',
            created_at: localPost.created_at || localPost.date || new Date().toISOString()
          };
        }
      }
    }

    if (!blog) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
      return res.status(404).send(renderNotFoundPage(slug));
    }

    // Fetch Previous/Next Day links (for daily digests) + Related/Recent posts for internal SEO mesh
    let prevDigest = null;
    let nextDigest = null;
    let relatedPosts = [];
    if (supabase) {
      const queries = [
        supabase
          .from('blogs')
          .select('slug, title, category, digest_date, created_at')
          .eq('is_published', true)
          .neq('slug', slug)
          .order('created_at', { ascending: false })
          .limit(4)
      ];

      if ((blog.post_kind === 'daily_digest' || blog.is_automated) && blog.digest_date) {
        queries.push(
          supabase
            .from('blogs')
            .select('slug, title, digest_date, created_at')
            .eq('is_published', true)
            .eq('post_kind', 'daily_digest')
            .lt('digest_date', blog.digest_date)
            .order('digest_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('blogs')
            .select('slug, title, digest_date, created_at')
            .eq('is_published', true)
            .eq('post_kind', 'daily_digest')
            .gt('digest_date', blog.digest_date)
            .order('digest_date', { ascending: true })
            .limit(1)
            .maybeSingle()
        );
      }

      const [relRes, prevRes, nextRes] = await Promise.all(queries);
      if (relRes && !relRes.error && Array.isArray(relRes.data)) relatedPosts = relRes.data;
      if (prevRes && !prevRes.error && prevRes.data) prevDigest = prevRes.data;
      if (nextRes && !nextRes.error && nextRes.data) nextDigest = nextRes.data;
    }

    const html = renderBlogHtmlPage(blog, { prevDigest, nextDigest, relatedPosts });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Link', `<https://sarojparajuli.com.np/blogs/${encodeURIComponent(slug)}>; rel="canonical"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(html);
  } catch (err) {
    console.error('[api/blog-page GET]', err);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).send(renderNotFoundPage(slug));
  }
};
