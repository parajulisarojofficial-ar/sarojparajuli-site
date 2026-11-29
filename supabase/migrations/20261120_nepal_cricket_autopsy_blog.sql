-- ==============================================================================
-- sarojparajuli.com.np — Migration 20261120_nepal_cricket_autopsy_blog
-- Sync Nepal vs. India A Cricket Diagnostic Report Card with Supabase Database
-- ==============================================================================

-- 1. Insert or update the Cricket Diagnostic blog in public.blogs
INSERT INTO public.blogs (
    title,
    slug,
    category,
    cover_image,
    excerpt,
    content,
    blog_type,
    preferred_section,
    is_published,
    created_at,
    updated_at
)
VALUES (
    'Nepal vs. India A: Diagnostic Report Card & The ODI Batting Mystery',
    'nepal-vs-india-a-cricket-diagnostic-report',
    'Cricket Tactical Diagnostic',
    'blogs/assets/nepal-cricket-autopsy-hero.jpg',
    'A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles.',
    'A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles. Access the full interactive diagnostic report card and Chart.js telemetry directly.',
    'personal',
    0,
    true,
    '2026-11-20 10:00:00+00',
    NOW()
)
ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    category = EXCLUDED.category,
    cover_image = EXCLUDED.cover_image,
    excerpt = EXCLUDED.excerpt,
    content = EXCLUDED.content,
    blog_type = EXCLUDED.blog_type,
    preferred_section = EXCLUDED.preferred_section,
    is_published = EXCLUDED.is_published,
    updated_at = NOW();

-- 2. Update public.site_content payload.posts array with the latest synced posts
UPDATE public.site_content
SET payload = jsonb_set(
    payload,
    '{posts}',
    '[
        {
            "id": "post-gta-6-evolution",
            "sn": "04",
            "title": "GTA Evolution (GTA 1 to 6): The 13-Year Hype, Day-One Launch Review, $1.5B Sales & The Future of Gaming",
            "slug": "history-of-gta-evolution-gta6-launch-analysis",
            "category": "Gaming Architecture & Economics",
            "blog_type": "tech",
            "preferred_section": 1,
            "date": "Nov 19, 2026",
            "read_time": "11 min read",
            "summary": "From 1997 top-down 2D chaos to GTA 6''s record-shattering $1.52B day-one sales and 12.4M concurrent players. A complete technical breakdown of GTA 1-6, the 13-year hype arc, day-one review, and how this launch permanently shifts the gaming industry.",
            "excerpt": "From 1997 top-down 2D chaos to GTA 6''s record-shattering $1.52B day-one sales and 12.4M concurrent players. A complete technical breakdown of GTA 1-6, the 13-year hype arc, day-one review, and how this launch permanently shifts the gaming industry.",
            "url": "blogs/history-of-gta-evolution-gta6-launch-analysis.html",
            "has_static_html": true,
            "image": "",
            "is_published": true
        },
        {
            "id": "a1ad97c5-efd1-47e4-9c8c-b510fd74a3e7",
            "sn": "03",
            "title": "The Overall Shift Of Tech From Normal Browising To AI Driven Workflows",
            "slug": "overall-shift-of-tech-to-ai-workflows",
            "category": "Artificial Intelligence & Workflows",
            "blog_type": "tech",
            "preferred_section": 1,
            "date": "Nov 14, 2026",
            "read_time": "3 min read",
            "summary": "The entire software ecosystem is quietly undergoing its most profound platform shift since the birth of the web browser. The era of clicking blue hyperlinks and skimming endless text is giving way to autonomous agentic workflows.",
            "excerpt": "The entire software ecosystem is quietly undergoing its most profound platform shift since the birth of the web browser. The era of clicking blue hyperlinks and skimming endless text is giving way to autonomous agentic workflows.",
            "content": "The entire software ecosystem is quietly undergoing its most profound platform shift since the birth of the web browser. For three decades, our primary relationship with digital knowledge has been transactional: open a browser, enter a query into a search engine, scan through a list of links, click, and manually synthesize information.\n\nToday, that paradigm is collapsing in real time. We are rapidly transitioning to AI-native execution workflows where models don''t just retrieve text\u2014they interpret intent, orchestrate APIs, synthesize multi-modal data, and complete multi-step goals autonomously.",
            "image": "",
            "has_static_html": false,
            "is_published": true
        },
        {
            "id": "post-nepal-cricket-diagnostic",
            "sn": "02",
            "title": "Nepal vs. India A: Diagnostic Report Card & The ODI Batting Mystery",
            "slug": "nepal-vs-india-a-cricket-diagnostic-report",
            "category": "Cricket Tactical Diagnostic",
            "blog_type": "personal",
            "preferred_section": 0,
            "date": "Nov 20, 2026",
            "read_time": "14 min read",
            "summary": "A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles.",
            "excerpt": "A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles.",
            "content": "A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles. Access the full interactive diagnostic report card and Chart.js telemetry directly.",
            "body": "A forensic diagnostic autopsy of Nepal cricket historic 26-all-out collapse against India A in Doha: player-by-player report cards, 7 root structural deficiencies, and the statistical enigma behind Nepal ODI batting struggles. Access the full interactive diagnostic report card and Chart.js telemetry directly.",
            "url": "blogs/nepal-vs-india-a-cricket-diagnostic-report.html",
            "has_static_html": true,
            "image": "blogs/assets/nepal-cricket-autopsy-hero.jpg",
            "is_published": true
        },
        {
            "id": "post-personal-1",
            "sn": "01",
            "title": "The Rhythm of Numbers and Strings: Why I Started Documenting My Journey",
            "slug": "rhythm-of-numbers-and-strings",
            "category": "Personal",
            "blog_type": "personal",
            "preferred_section": 0,
            "date": "Nov 9, 2026",
            "read_time": "3 min read",
            "summary": "Between calculating confidence intervals and fingerpicking acoustic chords late into the night, I realized that statistics and music are two languages speaking the same truth. This is why I document my life.",
            "excerpt": "Between calculating confidence intervals and fingerpicking acoustic chords late into the night, I realized that statistics and music are two languages speaking the same truth. This is why I document my life.",
            "content": "### Two Worlds, One Cadence\n\nPeople often ask me why someone who spends hours deriving probability distributions and designing multi-stage survey questionnaires also spends hours with a guitar resting across his knees.\n\nTo many, mathematics is cold and logical, while acoustic music is emotional and spontaneous. But the deeper I go into both, the more I see that they are fundamentally the same discipline: **finding harmony inside noise**.\n\n### The Math of Music\n\nWhen you fret a chord\u2014whether it is a simple open Em or a rich, resonant add9\u2014you are not just playing music. You are manipulating physical ratios of string length and acoustic frequency. Pythagoras knew this centuries ago: harmonics are pure arithmetic.\n\nIn statistics, when we analyze variance in survey data, we are listening for the underlying signal against background error. When I practice fingerpicking, each note must be placed precisely on time, yet breathe with emotion. Precision without soul is sterile calculation; soul without structure is chaos.\n\n### Why I Document Here\n\nI built this digital garden not just as a portfolio for jobs or academic applications, but as a permanent, open ledger of growth. As a final-year statistics student at Tri-Chandra Multiple Campus in Kathmandu, life is moving fast\u2014field surveys, regression models, coding scripts in Python, and acoustic covers recorded in quiet rooms.\n\nBy publishing directly into this space, I can write whenever inspiration strikes, whether on my phone or laptop, and share my honest thoughts with whoever stumbles across this site.\n\nThank you for reading, and welcome to my journey.",
            "body": "### Two Worlds, One Cadence\n\nPeople often ask me why someone who spends hours deriving probability distributions and designing multi-stage survey questionnaires also spends hours with a guitar resting across his knees.\n\nTo many, mathematics is cold and logical, while acoustic music is emotional and spontaneous. But the deeper I go into both, the more I see that they are fundamentally the same discipline: **finding harmony inside noise**.\n\n### The Math of Music\n\nWhen you fret a chord\u2014whether it is a simple open Em or a rich, resonant add9\u2014you are not just playing music. You are manipulating physical ratios of string length and acoustic frequency. Pythagoras knew this centuries ago: harmonics are pure arithmetic.\n\nIn statistics, when we analyze variance in survey data, we are listening for the underlying signal against background error. When I practice fingerpicking, each note must be placed precisely on time, yet breathe with emotion. Precision without soul is sterile calculation; soul without structure is chaos.\n\n### Why I Document Here\n\nI built this digital garden not just as a portfolio for jobs or academic applications, but as a permanent, open ledger of growth. As a final-year statistics student at Tri-Chandra Multiple Campus in Kathmandu, life is moving fast\u2014field surveys, regression models, coding scripts in Python, and acoustic covers recorded in quiet rooms.\n\nBy publishing directly into this space, I can write whenever inspiration strikes, whether on my phone or laptop, and share my honest thoughts with whoever stumbles across this site.\n\nThank you for reading, and welcome to my journey.",
            "image": "",
            "has_static_html": false,
            "is_published": true
        },
        {
            "id": "post-2",
            "sn": "02",
            "title": "How Nepali Citizens Can Claim a Free .com.np Domain",
            "slug": "how-to-claim-free-com-np-domain-nepal",
            "category": "Web & Digital Identity",
            "blog_type": "tech",
            "preferred_section": 1,
            "date": "Nov 7, 2026",
            "read_time": "4 min read",
            "summary": "Every Nepali citizen can claim a lifetime free .com.np domain through Mercantile Communication''s official portal. Learn how to verify availability, configure DNS nameservers, and prepare the required citizenship documents and cover letter.",
            "excerpt": "Every Nepali citizen can claim a lifetime free .com.np domain through Mercantile Communication''s official portal. Learn how to verify availability, configure DNS nameservers, and prepare the required citizenship documents and cover letter.",
            "url": "blogs/how-to-claim-free-com-np-domain-nepal.html",
            "has_static_html": true,
            "image": "",
            "is_published": true
        },
        {
            "id": "post-1",
            "sn": "01",
            "title": "Turning Light Into Sight: How the 2026 Nobel Prize in Optogenetics Is Transforming Treatment for Retinitis Pigmentosa and Beyond",
            "slug": "optogenetics-retinitis-pigmentosa",
            "category": "Neuroscience & Ophthalmology",
            "blog_type": "tech",
            "preferred_section": 1,
            "date": "Nov 6, 2026",
            "read_time": "12 min read",
            "summary": "A microscopic green alga gave scientists a molecular light switch for living nerve cells. Recognized with the 2026 Nobel Prize in Physiology or Medicine, optogenetics is bringing landmark vision restoration therapies to patients with late-stage retinitis pigmentosa and opening new frontiers across medicine.",
            "excerpt": "A microscopic green alga gave scientists a molecular light switch for living nerve cells. Recognized with the 2026 Nobel Prize in Physiology or Medicine, optogenetics is bringing landmark vision restoration therapies to patients with late-stage retinitis pigmentosa and opening new frontiers across medicine.",
            "url": "blogs/optogenetics-retinitis-pigmentosa.html",
            "has_static_html": true,
            "image": "blogs/assets/optogenetics-hero.jpg",
            "is_published": true
        }
    ]'::jsonb,
    true
),
updated_at = NOW()
WHERE id = 'main';
