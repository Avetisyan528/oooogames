-- Initial portfolio, categories, services and homepage hero, migrated from frontend/src/data/site.js.
-- Every insert is idempotent (on conflict do nothing): rerunning it never duplicates or overwrites
-- records that editors have since changed.

insert into categories (id, slug, name, sort_order) values
    ('cat-games', 'games', jsonb_build_object('en', 'Games', 'hy', 'Խաղեր', 'ru', 'Игры'), 10),
    ('cat-interactive', 'interactive-experiences',
        jsonb_build_object('en', 'Interactive experiences', 'hy', 'Ինտերակտիվ փորձառություններ', 'ru', 'Интерактивные проекты'), 20),
    ('cat-vr', 'vr', jsonb_build_object('en', 'Virtual reality', 'hy', 'Վիրտուալ իրականություն', 'ru', 'Виртуальная реальность'), 30),
    ('cat-3d-art', '3d-art', jsonb_build_object('en', '3D art', 'hy', '3D արվեստ', 'ru', '3D-арт'), 40),
    ('cat-education', 'education', jsonb_build_object('en', 'Education', 'hy', 'Կրթություն', 'ru', 'Образование'), 50),
    ('cat-game-jams', 'game-jams', jsonb_build_object('en', 'Game jams', 'hy', 'Գեյմ ջեմեր', 'ru', 'Геймджемы'), 60)
on conflict do nothing;

insert into projects (id, slug, title, summary, description, highlights, origin, origin_url, cover_image,
                      temporary_artwork, platforms, dev_status, publication, featured, sort_order, store_url,
                      published_at)
values
    ('project-timesplit', 'timesplit',
     jsonb_build_object('en', 'TimeSplit'),
     jsonb_build_object('en', 'Bend the rules. Rewind the fight. A fast-paced cartoon FPS where time is your most powerful weapon.'),
     jsonb_build_object('en', 'Step into a world where machines have taken over the hard work — and something has gone terribly wrong. Master a mechanical body and a powerful watch, take on rogue machines, and turn every battle into a playground of timing and strategy.'),
     jsonb_build_object('en', E'Bend, pause, and rewind time\nFast-paced first-person combat\nCreative weapons and abilities\nA stylized world of machines and mystery'),
     '{}', '', '/images/timesplit-cover.jpg', false, 'PC', 'in_development', 'published', true, 10,
     'https://store.steampowered.com/app/3781610/TimeSplit/', now()),
    ('project-truth-dealer', 'truth-dealer',
     jsonb_build_object('en', 'Truth Dealer'),
     jsonb_build_object('en', 'Look closer. Question everything. Put your fact-checking instincts to the test as a digital investigator.'),
     jsonb_build_object('en', 'Verify news articles, suspicious links, and social media accounts under pressure. Inspired by Papers, Please, Truth Dealer turns media literacy into a simulation puzzle game, challenging you to separate the genuine from the misleading.'),
     jsonb_build_object('en', E'Investigate news and social accounts\nSpot misleading links and fake information\nMake decisions against the clock'),
     jsonb_build_object('en', 'Developed for the HackToCheck Hackathon.'), 'https://hack2check.pjc.am/en/',
     '/images/placeholder-investigation.jpg', true, 'Android / iOS', 'completed', 'published', false, 20, '', now()),
    ('project-gtc-sandbox-vr', 'gtc-sandbox-vr',
     jsonb_build_object('en', 'GTC Sandbox VR'),
     jsonb_build_object('en', 'A familiar place. A whole new reality. Explore, play, and experiment inside a virtual GTC.'),
     jsonb_build_object('en', 'Explore the Coca-Cola Laboratory at the Gyumri Technology Center, reimagined as a virtual playground. Discover an interactive mix of minigames, classic challenges, and shooting experiences.'),
     jsonb_build_object('en', E'Explore the GTC laboratory in VR\nPlay a collection of interactive minigames\nDiscover shooting and skill challenges'),
     jsonb_build_object('en', 'Created for the Gyumri Game Conference.'),
     'https://www.facebook.com/p/Gyumri-Game-Conference-61550260263635/',
     '/images/placeholder-vr.jpg', true, 'VR', 'completed', 'published', false, 30, '', now()),
    ('project-puffs-adventure', 'puffs-adventure',
     jsonb_build_object('en', 'Puff’s Adventure'),
     jsonb_build_object('en', 'One little pufferfish. One big adventure. Save your reef with the ancient art of bubbles.'),
     jsonb_build_object('en', 'Step into the fins of Puff, a brave little pufferfish determined to save their home from a greedy reef king. Navigate an underwater world, solve puzzles, and stand up to oppression in a 3D platformer full of charm, humor, and a little rebellion.'),
     jsonb_build_object('en', E'Explore a playful underwater world\nSolve puzzles with bubble powers\nStand up to a greedy reef king'),
     jsonb_build_object('en', 'Created during Global Game Jam 2025.'), 'https://globalgamejam.org/',
     '/images/placeholder-ocean.jpg', true, 'PC', 'prototype', 'published', false, 40, '', now()),
    -- Awaiting approved media and publication details: kept as a private draft.
    ('project-state-mixer', 'state-mixer',
     jsonb_build_object('en', 'State Mixer'), '{}', '{}', '{}', '{}', '', '', false, '', 'in_development', 'draft',
     false, 50, '', null)
on conflict do nothing;

insert into project_media (id, project_id, position, kind, url, caption)
select 'media-timesplit-' || i, 'project-timesplit', i, 'image', '/images/timesplit-' || i || '.jpg', '{}'
from generate_series(0, 4) as i
on conflict do nothing;

insert into project_categories (project_id, category_id) values
    ('project-timesplit', 'cat-games'),
    ('project-truth-dealer', 'cat-games'),
    ('project-truth-dealer', 'cat-education'),
    ('project-gtc-sandbox-vr', 'cat-vr'),
    ('project-gtc-sandbox-vr', 'cat-interactive'),
    ('project-puffs-adventure', 'cat-games'),
    ('project-puffs-adventure', 'cat-game-jams')
on conflict do nothing;

insert into services (id, slug, title, summary, description, deliverables, request_label, tags, sort_order, active)
values
    ('service-game-development', 'game-development',
     jsonb_build_object('en', 'Full game development'),
     jsonb_build_object('en', 'From the first idea to the final build.'),
     jsonb_build_object('en', 'We bring games to life for PC, mobile, and VR. A complete creative and technical partnership, shaped around your project.'),
     jsonb_build_object('en', E'Concept and production planning\nGameplay systems and development\nArt and interface integration\nTesting, optimization, and launch support'),
     jsonb_build_object('en', 'Discuss your project', 'hy', 'Քննարկել ձեր նախագիծը', 'ru', 'Обсудить проект'),
     'PC, Mobile, VR', 10, true),
    ('service-prototyping', 'prototyping',
     jsonb_build_object('en', 'Game prototyping'),
     jsonb_build_object('en', 'Find the fun. Then build on it.'),
     jsonb_build_object('en', 'Turn your idea into something playable. Test the mechanics, explore the possibilities, and make your next decision with a controller in hand.'),
     jsonb_build_object('en', E'Core gameplay experiments\nRapid playable prototypes\nMechanics testing and iteration\nInteractive demos for events and showcases'),
     jsonb_build_object('en', 'Request a prototype', 'hy', 'Պատվիրել նախատիպ', 'ru', 'Заказать прототип'),
     'Playable prototypes, Mechanics', 20, true),
    ('service-game-design', 'game-design',
     jsonb_build_object('en', 'Game design'),
     jsonb_build_object('en', 'Make every interaction matter.'),
     jsonb_build_object('en', 'Compelling systems, thoughtful progression, and experiences built around the player. We help your game find its own voice.'),
     jsonb_build_object('en', E'Gameplay concepts and documentation\nCore loops and progression\nLevel and interaction design\nPlaytesting and design iteration'),
     jsonb_build_object('en', 'Discuss your design', 'hy', 'Քննարկել դիզայնը', 'ru', 'Обсудить дизайн'),
     'Systems, Player experience', 30, true),
    -- Hidden until an editor adds copy, relevant work and a responsible artist.
    ('service-3d-character-modeling', '3d-character-modeling',
     jsonb_build_object('en', '3D character modeling'),
     jsonb_build_object('en', 'Characters ready for your world.'),
     '{}', '{}',
     jsonb_build_object('en', 'Request a similar model', 'hy', 'Պատվիրել նմանատիպ մոդել', 'ru', 'Заказать похожую модель'),
     '3D, Characters', 40, false)
on conflict do nothing;

insert into service_projects (service_id, project_id, position) values
    ('service-game-development', 'project-timesplit', 0),
    ('service-game-development', 'project-puffs-adventure', 1),
    ('service-prototyping', 'project-truth-dealer', 0),
    ('service-prototyping', 'project-puffs-adventure', 1),
    ('service-game-design', 'project-timesplit', 0),
    ('service-game-design', 'project-gtc-sandbox-vr', 1)
on conflict do nothing;

-- Link legacy inquiries (which stored the service slug as text) to their service.
update inquiries i set service_id = s.id from services s where i.service_id is null and i.service = s.slug;

insert into site_settings (key, value) values ('hero', jsonb_build_object(
    'videoUrl', '',
    'posterUrl', '/images/timesplit-3.jpg',
    'headline', jsonb_build_object(
        'en', 'Small team. Big imagination. Games for all.',
        'hy', 'Փոքր թիմ։ Մեծ երևակայություն։ Խաղեր բոլորի համար։',
        'ru', 'Маленькая команда. Большое воображение. Игры для всех.'),
    'subline', jsonb_build_object(
        'en', 'Games, interactive experiences, VR and 3D art — made with curiosity in Gyumri, Armenia.',
        'hy', 'Խաղեր, ինտերակտիվ փորձառություններ, VR և 3D արվեստ՝ ստեղծված հետաքրքրասիրությամբ Գյումրիում։',
        'ru', 'Игры, интерактивные проекты, VR и 3D-арт — с любопытством из Гюмри, Армения.'),
    'primaryLabel', jsonb_build_object('en', 'Explore our work', 'hy', 'Դիտել մեր աշխատանքները', 'ru', 'Смотреть наши работы'),
    'secondaryLabel', jsonb_build_object('en', 'Start a project', 'hy', 'Սկսել նախագիծ', 'ru', 'Начать проект'),
    'secondaryTarget', 'contact'))
on conflict do nothing;
