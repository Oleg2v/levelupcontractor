/**
 * The URL map: every URL of levelupcontractor.com that the new site keeps (one entry per page,
 * at the same path), and the URLs it retires with a 301. The menu, footer, breadcrumbs, the SEO
 * head and later the sitemap and an SEO editor all read this one file; page builders never edit
 * it: whether a page exists (`built`) is derived at build time from src/pages.
 *
 * Source: the crawl of the live WordPress site of 2026-12-01 (url-map.csv, meta.json,
 * site-chrome.json, the page and post exports), never edited by hand except as noted:
 * - path: the live URL path, both slashes (trailingSlash 'always').
 * - label: their own menu or footer label where the page is in their menu or footer; otherwise
 *   the page's own WordPress title (posts: the post title; categories: the category name as
 *   their blog cards show it; thankyou: its heading "Thank you." without the period).
 * - parent: the page above it, for breadcrumbs ('/' for top-level pages; null for the home).
 * - template: what kind of page it is (one Astro page file, or one dynamic route, per template).
 * - title, description: the live <title> and meta description, with ranking claims and prices
 *   deleted ('' when the live page has none). Deletions only, these and no others:
 *     /general-contractor-los-angeles/  title "#1 "; description "Looking for the best general
 *       contractor in Los Angeles? "
 *     /about-us/  description "top-quality " (as the pages collection already does)
 *     /kitchen-remodeling-los-angeles/  description "Top-rated kitchen remodeling Los Angeles. "
 *     /how-much-does-it-cost-to-convert-a-garage-into-an-adu-in-los-angeles/  description "Garage
 *       to ADU conversion costs in Los Angeles range from $80K–$150K. "
 *     /home-remodeling-westlake-village-ca/  description "Top-rated "
 *     /home-remodeling-simi-valley-ca/, -santa-clarita-ca/, -thousand-oaks-ca/  description "top "
 *     /home-remodeling-malibu-ca/  title "Premier "
 *     /home-remodeling-pasadena-ca/  title " | Top Rated Contractor"
 *     /home-remodeling-calabasas-ca/  title "#1 "; description "Top-rated custom design, expert
 *       builds & fast service. "
 *     /home-remodeling-sherman-oaks/  title "#1 "; description "Top-rated design & construction. "
 *   Post titles are their headlines and stay as published. The SEO head (src/data/seo.ts, through
 *   Base.astro) renders these titles and descriptions on every page, the homepage included;
 *   posts use their own `seo` fields from the blog collection.
 * - confirmed: false while the URL map leaves a decision open (url-map action "keep?": video,
 *   thankyou, the 18 location pages, the 11 category archives) or proposes a redirect ("301?").
 * - built: true when a page file renders this path. A static page file builds its own path
 *   (src/pages/about-us.astro or about-us/index.astro → /about-us/). A dynamic route builds every
 *   entry of the template its parameter is named after, at its depth: src/pages/[post].astro →
 *   every 'post'; src/pages/category/[category].astro → every 'category'. Take its paths from
 *   `staticPathsOf(template)`. A trailing rest parameter named `[...page]` matches nothing or
 *   `page/<n>`: src/pages/blog/[...page].astro builds /blog/ and /blog/page/<n>/,
 *   src/pages/category/[category]/[...page].astro every category and its pages (their paths come
 *   from src/data/blog.ts, not staticPathsOf). A dynamic route builds only what this round's
 *   data is ready for (src/data/scope.ts): a service once src/data/fills/<slug>.ts exists, a
 *   sub-gallery once scope.ts GALLERIES_BUILT lists it, the blog list's pages up to
 *   LIST_PAGES_BUILT and the posts they list. So href() never links into a page the templates do
 *   not write. The build checks the claim against dist (integrations/hosting.mjs).
 * - page: the paged lists of the new site (design spec 3.7: 10 posts per page, so every
 *   WordPress /blog/page/<n>/ keeps its place): /blog/page/2/… and /category/<slug>/page/2/…,
 *   generated below from the blog collection (posts with `draft: true` never count; a post held
 *   by src/data/holds/ still does, so the map is never short of a page the blog writes). Each
 *   copies its list's first page (template, label, confirmed, description), with that page as its
 *   parent and the title suffix " – Page <n>" (spec 9). routesOf, childrenOf and staticPathsOf
 *   leave them out; `routes` has them.
 *
 * Retired URLs (`redirects`) become explicit 301 lines in dist/_redirects at build time
 * (integrations/hosting.mjs). No catch-all rules: Pages applies redirects before assets.
 */
// (both modules are import-free: routes.ts also runs alone, in the hosting check)
import { PER_PAGE, listOrder, pickFeatured, type PostLike } from '../components/blog/rules';
import { GALLERIES_BUILT, LIST_PAGES_BUILT } from './scope';

export type Template =
  | 'home' | 'about' | 'blog' | 'services' | 'service' | 'gallery' | 'subgallery' | 'video'
  | 'contact' | 'thankyou' | 'legal' | 'areas' | 'location' | 'category' | 'post' | 'studio';

export interface Route {
  /** '/about-us/' (always with both slashes) */
  path: string;
  /** Their own menu/footer label (see above) */
  label: string;
  /** Parent page for breadcrumbs; null for the home */
  parent: string | null;
  template: Template;
  /** Live <title>, ranking claims and prices deleted */
  title: string;
  /** Live meta description, same rule; '' when the live page has none */
  description: string;
  /** false while the URL map leaves the decision open ("keep?") */
  confirmed: boolean;
  /** A page file renders this path (derived at build time from src/pages) */
  built: boolean;
  /** Paged lists only: the page number (2…N) of /blog/page/<n>/ or /category/<slug>/page/<n>/ */
  page?: number;
}

export interface Redirect {
  from: string;
  to: string;
  /** false while the redirect is only proposed ("301?", the owner decides) */
  confirmed: boolean;
  why: string;
}

type Entry = Omit<Route, 'built'>;

// prettier-ignore
const entries: Entry[] = [
  { path: '/', label: 'Home', parent: null, template: 'home', confirmed: true,
    title: 'Home Remodeling Los Angeles | Level Up Contractor',
    description: 'Home remodeling Los Angeles for kitchens, baths, ADUs & full renovations. Licensed, insured contractors. Quality work. Get your free estimate today.' },
  { path: '/about-us/', label: 'About Us', parent: '/', template: 'about', confirmed: true,
    title: 'About Level Up Contractor | Family-Owned LA Remodeling Experts',
    description: 'Meet Ray Kalini and our team at Level Up Contractor — 10+ years transforming LA homes with 3D designs, dedicated project managers and craftsmanship across Los Angeles.' },
  { path: '/blog/', label: 'Blog', parent: '/', template: 'blog', confirmed: true,
    title: 'Remodeling Blog | LA Home Tips & Contractor Insights',
    description: 'Expert advice on kitchen/bathroom remodeling, ADU construction, backyard ideas and home additions from Level Up Contractor serving Los Angeles, CA' },
  { path: '/our-services/', label: 'Our Services', parent: '/', template: 'services', confirmed: true,
    title: 'Construction Services Los Angeles | Home Remodeling Company',
    description: 'Discover our comprehensive construction services in Los Angeles. We use 3D designs, handle permits and deliver functional spaces with minimal disruption.' },
  { path: '/kitchen-remodeling-los-angeles/', label: 'Kitchen Remodeling', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'Kitchen Remodeling Los Angeles | Kitchen Renovation Expert',
    description: 'Modern designs, quality work, on-time delivery. Book your free quote & upgrade your kitchen now!' },
  { path: '/bathroom-remodeling-los-angeles/', label: 'Bathroom Remodeling', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'Bathroom Remodeling Los Angeles CA | Level Up Contractor',
    description: 'Looking for bathroom remodeling Los Angeles, CA? Level Up Contractor offers custom designs, quality work, and free consultations. Call today!' },
  { path: '/backyard-remodeling/', label: 'Backyard Remodeling', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'Backyard Remodeling Los Angeles | Free Quote | Level Up',
    description: 'Backyard remodeling Los Angeles by Level Up Contractor. Custom patios, decks & designs with expert craftsmanship. Get your free quote today!' },
  { path: '/room-addition-los-angeles/', label: 'Room Addition', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'Room Addition Los Angeles Experts | Level Up Contractor',
    description: 'Room Addition Los Angeles by Level Up Contractor. Custom home additions, expert builders, and quality construction. Get your free estimate today!' },
  { path: '/general-contractor-los-angeles/', label: 'General Remodeling', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'General Contractor Los Angeles | Free Quote Today',
    description: 'Level Up Contractor delivers expert work, fast service, and free quotes. Call today!' },
  { path: '/adu-contractor-los-angeles/', label: 'ADU', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'ADU Contractor Los Angeles | Level Up Contractor',
    description: 'Level Up Contractor is your trusted ADU contractor Los Angeles homeowners rely on for design, permits & build. Start your ADU today.' },
  { path: '/garage-conversion-los-angeles/', label: 'Garage Conversion Contractor', parent: '/our-services/', template: 'service', confirmed: true,
    title: 'Garage Conversion Los Angeles Experts | Level Up Contractor',
    description: 'Garage Conversion Los Angeles by Level Up Contractor. Turn your garage into a modern ADU or living space. Free consultation today.' },
  { path: '/gallery/', label: 'Gallery', parent: '/', template: 'gallery', confirmed: true,
    title: 'Remodeling Gallery Los Angeles | Kitchen, ADU, Backyard Photos',
    description: 'Complete project gallery from Level Up Contractor: before & after photos of kitchen remodels, bathroom updates, ADU builds, backyard transformations, room additions across Los Angeles.' },
  { path: '/kitchen-remodeling-gallery/', label: 'Kitchen Remodeling Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'Kitchen Remodeling Gallery Los Angeles | Before & After',
    description: 'Stunning kitchen remodel photo gallery Los Angeles: custom cabinets, countertops, appliances, islands and full gut renovations by Level Up Contractor.' },
  { path: '/bathroom-remodeling-gallery/', label: 'Bathroom Remodeling Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'Bathroom Remodeling Photo Gallery | Modern LA Transformations',
    description: 'Before & after bathroom remodeling photos Los Angeles: luxury showers, vanities, tiling, custom designs by Level Up Contractor — see the difference!' },
  { path: '/backyard-remodeling-gallery/', label: 'Backyard Remodeling Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'Backyard Remodeling Gallery Los Angeles | Patios & Pools',
    description: 'Before & after photos of our Los Angeles backyard transformations: Alumawood patios, custom pools, outdoor kitchens, pavers, artificial turf and fire pits by Level Up Contractor.' },
  { path: '/room-addition-gallery/', label: 'Room Addition Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'Room Addition Gallery Los Angeles | Master Suites & Offices',
    description: 'Photo showcase of custom room additions in Los Angeles: family rooms, master suites, home offices, second-story expansions by Level Up Contractor.' },
  { path: '/general-remodeling-gallery/', label: 'General Remodeling Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'General Remodeling Photo Gallery | Los Angeles Transformations',
    description: 'Gallery of full home general remodeling projects in Los Angeles: interior updates, layout changes, solar installations and complete renovations by Level Up Contractor.' },
  { path: '/adu-gallery/', label: 'ADU Gallery', parent: '/gallery/', template: 'subgallery', confirmed: true,
    title: 'ADU Photo Gallery Los Angeles | Detached & Garage Conversions',
    description: 'Before & after ADU construction photos: detached units, attached ADUs, garage conversions in Los Angeles by Level Up Contractor — see rental-ready spaces.' },
  { path: '/video/', label: 'Video', parent: '/gallery/', template: 'video', confirmed: true,
    title: 'Video Gallery | Level Up Contractor Remodeling Projects',
    description: 'Watch our video portfolio of kitchen remodels, bathroom transformations, ADU builds, backyard renovations and room additions by Level Up Contractor in Los Angeles.' },
  { path: '/contact-us/', label: 'Contact Us', parent: '/', template: 'contact', confirmed: true,
    title: 'Contact Level Up Contractor | Free Consultation Los Angeles',
    description: 'Contact our Los Angeles remodeling experts for free 24-hour consultations. Call (855) 665-0708, email info@levelupcontractor.com or fill out the form — get your fixed-price estimate today!' },
  // New with this site (not a page of the live WordPress site): Ray's ADU Studio, full size. The
  // "Design your ADU" section on the homepage and the ADU and garage pages opens it.
  { path: '/adu-on-your-lot/', label: 'ADU lot planner', parent: '/', template: 'studio', confirmed: true,
    title: 'See an ADU on Your Own Lot | Level Up Contractor',
    description: 'Explore an ADU on your lot using Los Angeles County parcel and building records.' },
  { path: '/design-your-adu/', label: 'Design your ADU', parent: '/', template: 'studio', confirmed: true,
    title: 'Design Your ADU in 3D | Level Up Contractor',
    description: 'Design an ADU for your Los Angeles property: pick a type, from a garage conversion to an SB 9 lot split, lay out the rooms, choose finishes, and see it in 3D and on a floor plan.' },
  { path: '/thankyou/', label: 'Thank you', parent: '/contact-us/', template: 'thankyou', confirmed: false,
    title: 'Thankyou - LEVEL UP',
    description: 'Thank you. Your submission has been received. We will be in touch and contact you soon. Go Back Home Follow Us Facebook Instagram Youtube Tiktok Yelp Houzz' },
  { path: '/privacy-policy/', label: 'Privacy Policy', parent: '/', template: 'legal', confirmed: true,
    title: 'Privacy Policy | Level Up Contractor Los Angeles',
    description: 'Learn how Level Up Contractor protects your personal information — secure data collection, SSL encryption, no selling to third parties, SMS consent details for California residents.' },
  { path: '/terms-and-conditions/', label: 'Terms and Conditions', parent: '/', template: 'legal', confirmed: true,
    title: 'Terms & Conditions | Level Up Contractor Services',
    description: 'Review our Terms of Service for Level Up Contractor: site usage, privacy, SMS messaging, arbitration, liability disclaimer and California jurisdiction details.' },
  // (not on the live site: their city pages link to /service-areas/, which answers 404 there; the
  // new site builds it as the hub of the city pages. Title and description: their own words, from
  // the Burbank and Glendale pages' H2 "Service Areas" and the Calabasas and Sherman Oaks pages'
  // service-area sentence, verbatim.)
  { path: '/service-areas/', label: 'Service Areas', parent: '/', template: 'areas', confirmed: true,
    title: 'Service Areas | Level Up Contractor',
    description: 'We proudly serve the Greater Los Angeles area, covering communities from Camarillo and Oxnard in the west to Ontario in the east, and from Santa Clarita in the north to Long Beach in the south.' },
  { path: '/home-remodeling-sherman-oaks/', label: 'Sherman Oaks', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Sherman Oaks | Upgrade Your Space',
    description: 'Transform your space with expert home remodeling Sherman Oaks, CA. Fast, quality service. Get your free quote today!' },
  { path: '/home-remodeling-calabasas-ca/', label: 'Calabasas', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Calabasas, CA | Get Your Free Quote',
    description: 'Transform your estate with luxury home remodeling Calabasas. Claim your free estimate today!' },
  { path: '/home-remodeling-encino-ca/', label: 'Encino', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Encino, CA | Custom Home Renovations',
    description: 'Transform your home with expert home remodeling services in Encino, CA. Custom kitchens, luxury baths & full home makeovers. Call (855) 665-0708!' },
  { path: '/home-remodeling-pasadena-ca/', label: 'Pasadena', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Pasadena, CA',
    description: 'Transform your space with expert home remodeling Pasadena, CA. Custom kitchens, luxury baths & full builds. Call for a free quote: (855) 665-0708!' },
  { path: '/home-remodeling-malibu-ca/', label: 'Malibu', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Malibu, CA | Design & Build',
    description: 'Full-service Home Remodeling Malibu, CA. Custom architectural designs, luxury kitchens, baths & complete estate builds. Call (855) 665-0708 today!' },
  { path: '/home-remodeling-woodland-hills-ca/', label: 'Woodland Hills', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Woodland Hills, CA | Design & Build',
    description: 'Full-service Home Remodeling Woodland Hills, CA. Custom kitchens, luxury baths & full-home transformations. Call for a free quote: (855) 665-0708!' },
  { path: '/home-remodeling-burbank-ca/', label: 'Burbank', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Burbank, CA | Level Up Contractor',
    description: 'Licensed Home Remodeling Burbank, CA experts. Level Up Contractor delivers custom kitchens, baths & ADU builds. Call now: (855) 665-0708!' },
  { path: '/home-remodeling-glendale-ca/', label: 'Glendale', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Glendale, CA | Level Up Contractor',
    description: 'Licensed Home Remodeling Glendale, CA experts. Level Up Contractor specializes in custom kitchens, baths & ADUs. Call today: (855) 665-0708!' },
  { path: '/home-remodeling-thousand-oaks-ca/', label: 'Thousand Oaks', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Thousand Oaks, CA | Call Today',
    description: 'Transform your space with home remodeling in Thousand Oaks, CA. Custom kitchens, baths & full home renovations. Call (855) 665-0708 today!' },
  { path: '/home-remodeling-santa-clarita-ca/', label: 'Santa Clarita', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Santa Clarita, CA | Free Estimates',
    description: 'Transform your house with home remodeling in Santa Clarita, CA. Custom kitchens, baths & additions. Call (855) 665-0708 today for a free quote!' },
  { path: '/home-remodeling-simi-valley-ca/', label: 'Simi Valley', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Simi Valley, CA | Local Experts',
    description: 'Transform your space with home remodeling in Simi Valley, CA. Custom kitchens, baths & additions. Call (855) 665-0708 today for a free quote!' },
  { path: '/home-remodeling-oak-park-ca/', label: 'Oak Park', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Oak Park, CA | Level Up Contractor',
    description: 'Licensed home remodeling Oak Park, CA. Kitchens, baths, ADUs, room additions & whole-house renovations. Ventura County permits handled. Free estimate.' },
  { path: '/home-remodeling-agoura-hills-ca/', label: 'Agoura Hills', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Agoura Hills, CA | Level Up Contractor',
    description: 'Licensed design-build home remodeling Agoura Hills, CA. Kitchens, bathrooms, room additions, ADUs and backyards. Itemized estimates. Call (855) 665-0708.' },
  { path: '/home-remodeling-westlake-village-ca/', label: 'Westlake Village', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Westlake Village, CA | Level Up Contractor',
    description: 'Home Remodeling Westlake Village, CA. Custom renovations, kitchens, baths, & total makeovers. Free estimate! Call (855) 665-0708 today.' },
  { path: '/home-remodeling-northridge-ca/', label: 'Northridge', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Northridge CA | Level Up Contractor',
    description: 'Need home remodeling in Northridge? Level Up Contractor transforms kitchens, bathrooms and homes. Call (855) 665-0708 for your project today!' },
  { path: '/home-remodeling-granada-hills-ca/', label: 'Granada Hills', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Granada Hills, CA | Level Up Contractor',
    description: 'Plan your home remodel in Granada Hills, CA with Level Up Contractor. See kitchen and bath remodeling, ADUs, and room additions. Call (855) 665-0708.' },
  { path: '/home-remodeling-chatsworth-ca/', label: 'Chatsworth', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Chatsworth, CA | Level Up Contractor',
    description: 'Licensed home remodeling in Chatsworth, CA. Kitchens, baths, ADUs, additions & garage conversions. Design to construction. Call (855) 665-0708 today.' },
  { path: '/home-remodeling-porter-ranch-ca/', label: 'Porter Ranch', parent: '/service-areas/', template: 'location', confirmed: false,
    title: 'Home Remodeling Porter Ranch, CA | Level Up Contractor',
    description: 'Home remodeling in Porter Ranch, CA: Kitchens, baths, additions & ADUs. We handle HOA & permits with one team. Call for a free estimate!' },
  { path: '/category/adu-room-addition-garage-conversion/', label: 'Adu / Room Addition / Garage conversion', parent: '/blog/', template: 'category', confirmed: false,
    title: 'ADU, Room Addition & Garage Conversion Guide LA',
    description: 'Expert guides on ADU construction, room additions and garage conversions in Los Angeles: permits, costs, designs from Level Up Contractor.' },
  { path: '/category/backyard-remodeling/', label: 'Backyard Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Backyard Remodeling Ideas | Los Angeles Outdoor Living',
    description: 'Backyard remodeling blog: patios, pools, outdoor kitchens, artificial turf tips and trends for LA homeowners by Level Up Contractor.' },
  { path: '/category/bathroom-remodeling/', label: 'Bathroom Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Bathroom Remodeling Tips | Los Angeles Design Ideas',
    description: 'Bathroom remodeling blog: modern shower ideas, vanity trends, tiling tips and renovation guides for LA homes by Level Up Contractor.' },
  { path: '/category/bedroom-remodeling/', label: 'Bedroom Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Bedroom Remodeling Ideas | Los Angeles Master Suites',
    description: 'Bedroom remodel inspiration: master suite additions, layout changes, built-ins and design trends from Level Up Contractor Los Angeles.' },
  { path: '/category/construction-trends/', label: 'Construction Trends', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Construction Trends 2026 | LA Remodeling Insights',
    description: 'Latest construction trends for Los Angeles: modern designs, smart homes, sustainable builds from Level Up Contractor experts.' },
  { path: '/category/design-inspiration/', label: 'Design Inspiration', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Design Inspiration | Los Angeles Remodeling Ideas',
    description: 'Explore creative design inspiration for kitchen, bathroom, backyard and ADU projects from Level Up Contractor\'s Los Angeles remodeling experts.' },
  { path: '/category/full-home-remodeling/', label: 'Full Home Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Full Home Remodeling Blog | Los Angeles Transformations',
    description: 'Insights on complete home remodeling projects in Los Angeles: planning, costs, trends and before/after from Level Up Contractor.' },
  { path: '/category/general-remodeling/', label: 'General Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'General Remodeling Guide | Los Angeles Home Updates',
    description: 'General home remodeling advice: interiors, exteriors, solar, pools — planning and execution tips from Level Up Contractor experts.' },
  { path: '/category/home-renovation-tips/', label: 'Home Renovation Tips', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Home Renovation Tips | LA Contractor Guide',
    description: 'Practical home renovation tips for Los Angeles homeowners: budgeting, timelines, permits and design ideas from Level Up Contractor.' },
  { path: '/category/kitchen-remodeling/', label: 'Kitchen Remodeling', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Kitchen Remodeling Tips | LA Design & Trends',
    description: 'Kitchen remodeling tips: cabinet trends, island designs, appliance upgrades and full renovation guides for Los Angeles by Level Up Contractor.' },
  { path: '/category/sustainability-in-construction/', label: 'Sustainability in Construction', parent: '/blog/', template: 'category', confirmed: false,
    title: 'Sustainability in Construction Tips | Green Remodeling LA',
    description: 'Eco-friendly construction tips: energy-efficient solar panels, sustainable materials and green home upgrades by Level Up Contractor Los Angeles.' },
  { path: '/how-to-maximize-roi-with-an-adu-in-los-angeles/', label: 'How to Maximize ROI With an ADU in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Maximize ROI With an ADU in Los Angeles',
    description: 'Learn how to maximize your ROI with an ADU in Los Angeles. Discover how placement, design, permits and financing boost rental income and home value.' },
  { path: '/how-to-increase-home-value-with-a-full-remodel-in-los-angeles/', label: 'How to Increase Home Value With a Full Remodel in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Increase Home Value With a Full Remodel in Los Angeles',
    description: 'Discover how a full home remodel in Los Angeles increases property value. Learn smart strategies for kitchens, layouts, indoor-outdoor living, and ADUs.' },
  { path: '/is-a-room-addition-worth-it-in-los-angeles/', label: 'Is a Room Addition Worth It in Los Angeles?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Is a Room Addition Worth It in Los Angeles?',
    description: 'Is a room addition worth it in Los Angeles? Explore costs, timelines, permits, ROI and how to decide if expanding your home makes sense for your home.' },
  { path: '/modern-full-home-remodeling-ideas-for-los-angeles-homes/', label: 'Modern Full Home Remodeling Ideas for Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Modern Full Home Remodeling Ideas for Los Angeles Homes',
    description: 'Discover modern full home remodeling ideas for Los Angeles homes, from open layouts and luxury kitchens to ADUs and smart, sustainable upgrades.!' },
  { path: '/the-best-kitchen-flooring-options-for-los-angeles-homes/', label: 'The Best Kitchen Flooring Options for Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'The Best Kitchen Flooring Options for Los Angeles Homes',
    description: 'Explore the best kitchen flooring options for Los Angeles homes, including tile, hardwood, vinyl, stone, concrete, cork, and bamboo.' },
  { path: '/how-to-plan-a-functional-backyard-remodel-in-los-angeles-a-complete-guide/', label: 'How to Plan a Functional Backyard Remodel in Los Angeles: A Complete Guide', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Plan a Functional Backyard Remodel in Los Angeles: A Complete Guide',
    description: 'Transform your Los Angeles backyard into a functional, year-round outdoor living space with this complete remodeling, budgeting, and permitting guide.' },
  { path: '/best-patio-remodeling-ideas-for-your-los-angeles-home/', label: 'Best Patio Remodeling Ideas for Your Los Angeles Home', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Best Patio Remodeling Ideas for Your Los Angeles Home',
    description: 'Discover the best patio remodeling ideas for your Los Angeles home, from pergolas to outdoor kitchens, fire pits, lighting, and more.' },
  { path: '/how-much-does-it-cost-to-convert-a-garage-into-an-adu-in-los-angeles/', label: 'How Much Does It Cost to Convert a Garage Into an ADU in Los Angeles?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How Much Does It Cost to Convert a Garage Into an ADU in Los Angeles?',
    description: 'Learn pricing, permits, timelines, and ROI before you build.' },
  { path: '/should-you-remodel-before-selling-your-los-angeles-home-what-actually-adds-value/', label: 'Should You Remodel Before Selling Your Los Angeles Home?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Should You Remodel Before Selling Your Los Angeles Home?',
    description: 'Should you remodel before selling your Los Angeles home? Learn which upgrades boost value, attract buyers, and maximize your sale price.' },
  { path: '/choosing-a-kitchen-remodel-contractor-in-los-angeles-what-you-need-to-know/', label: 'Choosing a Kitchen Remodel Contractor in Los Angeles: What You Need to Know', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Choosing a Kitchen Remodel Contractor in Los Angeles?',
    description: 'Choosing a kitchen remodel contractor in Los Angeles? Learn how to verify licenses, compare bids, check references, and avoid costly mistakes.' },
  { path: '/planning-a-bathroom-remodel-in-los-angeles-here-is-how-long-it-takes/', label: 'Planning a Bathroom Remodel in Los Angeles? Here Is How Long It Takes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Planning a Bathroom Remodel in Los Angeles? Here Is How Long It Takes',
    description: 'Planning a bathroom remodel in Los Angeles? Learn exactly how long design, permits, and construction take from start to finish with Level Up Contractor.' },
  { path: '/how-long-does-a-kitchen-remodel-take-in-los-angeles/', label: 'How Long Does a Kitchen Remodel Take in Los Angeles?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How Long Does a Kitchen Remodel Take in Los Angeles?',
    description: 'Planning a kitchen remodel in Los Angeles? Discover a realistic timeline, from permits to materials, with Level Up Contractor\'s expert guide.' },
  { path: '/signs-its-time-to-remodel-your-home-in-los-angeles/', label: 'Signs It’s Time to Remodel Your Home in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Signs It\'s Time to Remodel Your Home in Los Angeles',
    description: 'Is your LA home living up to its potential? Spot the signs it\'s time to remodel, from rising bills to awkward layouts, and build value.' },
  { path: '/adu-vs-garage-conversion-in-los-angeles-which-is-better-for-your-property/', label: 'ADU vs Garage Conversion in Los Angeles: Which Is Better for Your Property?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'ADU vs Garage Conversion in Los Angeles: Which Is Better for Your Property?',
    description: 'Deciding between an ADU or garage conversion in Los Angeles? Compare costs, timelines, and property value to make the best choice for your home.' },
  { path: '/how-much-does-home-remodeling-cost-in-los-angeles/', label: 'How Much Does Home Remodeling Cost in Los Angeles?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How Much Does Home Remodeling Cost in Los Angeles?',
    description: 'Discover real home remodeling costs in Los Angeles, from kitchens to full renovations. Get budget tips, timelines, and expert advice to plan smart.' },
  { path: '/7-signs-your-los-angeles-home-needs-a-full-remodel/', label: '7 Signs Your Los Angeles Home Needs a Full Remodel', parent: '/blog/', template: 'post', confirmed: true,
    title: '7 Signs Your Los Angeles Home Needs a Full Remodel - LEVEL UP',
    description: '7 signs your Los Angeles home needs a full remodel. Improve layout, energy efficiency, and property value with a strategic renovation.' },
  { path: '/is-building-an-adu-in-los-angeles-worth-it/', label: 'Is Building an ADU in Los Angeles Worth It?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Is Building an ADU in Los Angeles Worth It? - LEVEL UP',
    description: 'Learn which remodeling projects add the most value in Los Angeles. Kitchens, bathrooms, ADUs, and outdoor living upgrades can boost both lifestyle and resale value.' },
  { path: '/5-remodeling-projects-that-add-the-most-value-in-los-angeles/', label: '5 Remodeling Projects That Add the Most Value in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: '5 Remodeling Projects That Add the Most Value in Los Angeles - LEVEL UP',
    description: 'Discover the top 5 home remodeling projects in Los Angeles that deliver the best value. Learn how kitchens, bathrooms, ADUs, and outdoor spaces maximize lifestyle and ROI with Level Up Contractor.' },
  { path: '/essential-questions-to-ask-your-los-angeles-remodeling-contractor/', label: 'Essential Questions to Ask Your Los Angeles Remodeling Contractor', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Essential Questions to Ask Your Los Angeles Remodeling Contractor - LEVEL UP',
    description: 'Discover the essential questions to ask your Los Angeles contractor to ensure a smooth, stress-free, and successful home remodel with Level Up Contractor.' },
  { path: '/open-concept-remodels-that-work-best-in-los-angeles-homes/', label: 'Open-Concept Remodels That Work Best In Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Open-Concept Remodels That Work Best In Los Angeles Homes - LEVEL UP',
    description: 'Discover how open-concept remodels can enhance Los Angeles homes. Learn layout, lighting, and design strategies from Level Up Contractor for maximum flow, space, and value.' },
  { path: '/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/', label: 'Remodeling Hillside Homes In Los Angeles: Challenges And Smart Solutions', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Remodeling Hillside Homes In Los Angeles: Challenges And Smart Solutions - LEVEL UP',
    description: 'Explore smart solutions for remodeling hillside homes in Los Angeles. Learn how to address structural, drainage, and design challenges with expert guidance from Level Up Contractor.' },
  { path: '/hire-the-best-los-angeles-contractor-for-your-home-remodeling-project/', label: 'Hire the Best Los Angeles Contractor for Your Home Remodeling Project', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Hire the Best Los Angeles Contractor for Your Home Remodeling Project - LEVEL UP',
    description: 'Find the best contractor for home remodeling in Los Angeles. Learn how to vet, hire, and manage projects with professional guidance from Level Up Contractor.' },
  { path: '/is-it-better-to-renovate-or-rebuild-in-los-angeles-a-cost-comparison-guide/', label: 'Is It Better to Renovate or Rebuild in Los Angeles? A Cost Comparison Guide', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Is It Better to Renovate or Rebuild in Los Angeles? A Cost Comparison Guide - LEVEL UP',
    description: 'Should you renovate or rebuild in Los Angeles? Compare costs, timelines, and long-term value in this detailed guide from Level Up Contractor.' },
  { path: '/how-to-phase-a-whole-home-remodel-in-los-angeles-without-moving-out/', label: 'How to Phase a Whole-Home Remodel in Los Angeles Without Moving Out', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Phase a Whole-Home Remodel in Los Angeles Without Moving Out - LEVEL UP',
    description: 'Learn how to phase a whole-home remodel in Los Angeles without moving out. Discover practical strategies, safety tips, and planning advice from Level Up Contractor.' },
  { path: '/modern-vs-traditional-remodeling-styles-in-los-angeles-homes/', label: 'Modern vs. Traditional Remodeling Styles in Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Modern vs. Traditional Remodeling Styles in Los Angeles Homes - LEVEL UP',
    description: 'Compare modern and traditional remodeling styles in Los Angeles homes. Learn about layouts, materials, colors, and technology to guide your next home renovation with Level Up Contractor.' },
  { path: '/designing-for-earthquakes-smart-remodeling-choices-in-los-angeles/', label: 'Designing for Earthquakes: Smart Remodeling Choices in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Designing for Earthquakes: Smart Remodeling Choices in Los Angeles - LEVEL UP',
    description: 'Learn smart earthquake-resistant remodeling choices for Los Angeles homes. Discover design, structural, and utility upgrades to protect your home and family with Level Up Contractor.' },
  { path: '/lighting-and-color-upgrades-that-transform-los-angeles-interiors/', label: 'Lighting and Color Upgrades That Transform Los Angeles Interiors', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Lighting and Color Upgrades That Transform Los Angeles Interiors - LEVEL UP',
    description: 'Transform your Los Angeles home with lighting and color upgrades. Discover expert interior remodeling tips, design ideas, and strategies from Level Up Contractor.' },
  { path: '/how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes/', label: 'How 3D Rendering Helps Los Angeles Homeowners Avoid Remodeling Mistakes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How 3D Rendering Helps Los Angeles Homeowners Avoid Remodeling Mistakes - LEVEL UP',
    description: 'Discover how 3D rendering helps Los Angeles homeowners avoid remodeling mistakes. Learn how visualization improves design, layouts, and project planning with Level Up Contractor.' },
  { path: '/garage-conversions-in-los-angeles-transform-your-space-into-a-rental-ready-adu/', label: 'Garage Conversions in Los Angeles: Transform Your Space Into a Rental-Ready ADU', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Garage Conversions in Los Angeles: Transform Your Space Into a Rental-Ready ADU - LEVEL UP',
    description: 'Discover how garage conversions in Los Angeles can transform your space into a rental-ready ADU. Learn design, layout, and permit tips from Level Up Contractor.' },
  { path: '/luxury-bathroom-remodels-in-los-angeles-spa-like-upgrades/', label: 'Luxury Bathroom Remodels in Los Angeles: Spa-Like Upgrades', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Luxury Bathroom Remodels in Los Angeles: Spa-Like Upgrades - LEVEL UP',
    description: 'Discover luxury bathroom remodel ideas in Los Angeles. Learn spa-like upgrades, high-end materials, and design tips from Level Up Contractor.' },
  { path: '/adu-layout-and-design-tips-for-los-angeles-homeowners-maximize-usable-space/', label: 'ADU Layout and Design Tips for Los Angeles Homeowners: Maximize Usable Space', parent: '/blog/', template: 'post', confirmed: true,
    title: 'ADU Layout and Design Tips for Los Angeles Homeowners: Maximize Usable Space - LEVEL UP',
    description: 'Maximize usable space in your Los Angeles ADU with smart layouts and design tips. Learn how Level Up Contractor creates functional, stylish, and code-compliant accessory dwelling units.' },
  { path: '/kitchen-remodeling-in-los-angeles-creative-storage-solutions-for-modern-homes/', label: 'Kitchen Remodeling in Los Angeles: Creative Storage Solutions for Modern Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Kitchen Remodeling in Los Angeles: Creative Storage Solutions for Modern Homes - LEVEL UP',
    description: 'Discover creative storage solutions for modern kitchen remodels in Los Angeles. Learn design tips, smart organization ideas, and expert insights from Level Up Contractor.' },
  { path: '/remodeling-technologies-in-los-angeles-homes-innovations-transforming-2026-projects/', label: 'Remodeling Technologies in Los Angeles Homes: Innovations Transforming 2026 Projects', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Remodeling Technologies in Los Angeles Homes: Innovations Transforming 2026 Projects - LEVEL UP',
    description: 'Explore the top remodeling technologies transforming Los Angeles homes in 2026. Learn about smart systems, 3D design, and sustainable solutions with Level Up Contractor.' },
  { path: '/small-bathroom-remodeling-in-los-angeles-how-to-get-big-results/', label: 'Small Bathroom Remodeling in Los Angeles: How to Get Big Results', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Small Bathroom Remodeling in Los Angeles: How to Get Big Results - LEVEL UP',
    description: 'Transform small bathrooms in Los Angeles with smart remodeling tips. Learn space-saving layouts, storage ideas, and design strategies from Level Up Contractor.' },
  { path: '/whole-home-remodel-mistakes-los-angeles-homeowners-should-avoid/', label: 'Whole-Home Remodel Mistakes Los Angeles Homeowners Should Avoid', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Whole-Home Remodel Mistakes Los Angeles Homeowners Should Avoid - LEVEL UP',
    description: 'Avoid costly whole-home remodel mistakes in Los Angeles. Learn what to watch out for and how Level Up Contractor helps homeowners remodel smarter and stress-free.' },
  { path: '/interior-remodeling-in-los-angeles-tips-to-maximize-light-and-flow/', label: 'Interior Remodeling in Los Angeles: Tips to Maximize Light and Flow', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Interior Remodeling in Los Angeles: Tips to Maximize Light and Flow - LEVEL UP',
    description: 'Learn how to maximize light and flow in your Los Angeles home with smart interior remodeling tips. Discover layout, lighting, and design ideas from Level Up Contractor.' },
  { path: '/closet-and-storage-solutions-remodeling-tips-to-maximize-your-bedroom-space/', label: 'Closet and Storage Solutions: Remodeling Tips to Maximize Your Bedroom Space', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Closet and Storage Solutions: Remodeling Tips to Maximize Your Bedroom Space - LEVEL UP',
    description: 'Maximize bedroom space in Los Angeles with smart closet and storage solutions. Learn tips from Level Up Contractor for functional, stylish, and organized bedrooms.' },
  { path: '/adu-design-mistakes-to-avoid-tips-for-los-angeles-homeowners/', label: 'ADU Design Mistakes to Avoid: Tips for Los Angeles Homeowners', parent: '/blog/', template: 'post', confirmed: true,
    title: 'ADU Design Mistakes to Avoid: Tips for Los Angeles Homeowners - LEVEL UP',
    description: 'Avoid costly ADU design mistakes in Los Angeles. Level Up Contractor offers tips on permits, energy efficiency, layout, and construction for profitable, code-compliant ADUs.' },
  { path: '/beyond-cabinets-and-counters-unexpected-kitchen-upgrades-that-add-value/', label: 'Beyond Cabinets and Counters: Unexpected Kitchen Upgrades That Add Value', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Beyond Cabinets and Counters: Unexpected Kitchen Upgrades That Add Value - LEVEL UP',
    description: 'Discover unexpected kitchen upgrades beyond cabinets and countertops that increase your Los Angeles home’s value. Level Up Contractor guides homeowners through functional, stylish remodels.' },
  { path: '/hidden-potential-turning-underused-la-properties-into-income-generating-adus/', label: 'Hidden Potential: Turning Underused LA Properties into Income-Generating ADUs', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Hidden Potential: Turning Underused LA Properties into Income-Generating ADUs - LEVEL UP',
    description: 'Transform underused LA property into an income-generating ADU. Level Up Contractor guides homeowners through design, permits, and construction for maximum value.' },
  { path: '/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/', label: 'Modern Bedroom Remodeling in LA: Combining Function, Comfort, and Style', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Modern Bedroom Remodeling in LA: Combining Function, Comfort, and Style - LEVEL UP',
    description: 'Transform your Los Angeles bedroom with modern remodeling ideas. Learn tips from Level Up Contractor on combining function, comfort, and style in your home.' },
  { path: '/upgrading-your-bathroom-without-overhaul-strategic-remodel-tips-for-los-angeles/', label: 'Upgrading Your Bathroom Without Overhaul: Strategic Remodel Tips for Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Upgrading Your Bathroom Without Overhaul: Strategic Remodel Tips for Los Angeles - LEVEL UP',
    description: 'Upgrade your Los Angeles bathroom without a full renovation. Learn strategic tips from Level Up Contractor on fixtures, lighting, storage, flooring, and smart design.' },
  { path: '/popular-backyard-upgrades-for-la-homes/', label: 'Backyard Makeovers That Increase Home Value and Lifestyle in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Backyard Makeovers That Increase Home Value and Lifestyle in Los Angeles - LEVEL UP',
    description: 'Transform your Los Angeles backyard with Level Up Contractor. Discover backyard makeover ideas that boost property value, enhance lifestyle, and create functional outdoor living spaces.' },
  { path: '/the-kitchen-workflow-how-los-angeles-homes-can-remodel-for-maximum-efficiency/', label: 'The Kitchen Workflow: How Los Angeles Homes Can Remodel for Maximum Efficiency', parent: '/blog/', template: 'post', confirmed: true,
    title: 'The Kitchen Workflow: How Los Angeles Homes Can Remodel for Maximum Efficiency - LEVEL UP',
    description: 'Maximize your Los Angeles kitchen efficiency with remodels that prioritize workflow, storage, and smart design. Level Up Contractor guides homeowners through functional, stylish upgrades.' },
  { path: '/fast-track-your-room-addition-in-los-angeles-how-to-pick-the-right-contractor/', label: 'Fast-Track Your Room Addition in Los Angeles: How to Pick the Right Contractor', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Fast-Track Your Room Addition in Los Angeles: How to Pick the Right Contractor - LEVEL UP',
    description: 'Fast-track your room addition in Los Angeles with the right contractor. Learn how Level Up Contractor manages design, permits, and construction efficiently for stress-free home expansions.' },
  { path: '/los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling/', label: 'Los Angeles Home Construction FAQ 2026: Everything Homeowners Should Know Before Remodeling', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Los Angeles Home Construction FAQ 2026: Everything Homeowners Should Know Before Remodeling - LEVEL UP',
    description: 'Learn everything Los Angeles homeowners need to know about home remodeling in 2026. Level Up Contractor covers permits, costs, trends, and Title 24 compliance for stress-free construction.' },
  { path: '/california-casual-interior-design-modern-renovation-ideas-for-la-homeowners/', label: 'California Casual Interior Design: Modern Renovation Ideas for LA Homeowners', parent: '/blog/', template: 'post', confirmed: true,
    title: 'California Casual Interior Design: Modern Renovation Ideas for LA Homeowners - LEVEL UP',
    description: 'Explore modern California Casual interior design ideas for LA homeowners. Learn how Level Up Contractor brings relaxed, natural, and modern renovation styles to life in Los Angeles homes.' },
  { path: '/maximalism-in-2025-how-bold-interior-design-is-transforming-los-angeles-homes/', label: 'Maximalism in 2025: How Bold Interior Design Is Transforming Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Maximalism in 2025: How Bold Interior Design Is Transforming Los Angeles Homes - LEVEL UP',
    description: 'Discover how maximalism is transforming Los Angeles homes in 2025. Level Up Contractor helps homeowners create bold, vibrant interiors with expert remodeling and design guidance.' },
  { path: '/how-to-choose-the-most-reliable-adu-contractor-in-los-angeles/', label: 'How to Choose the Most Reliable ADU Contractor in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Choose the Most Reliable ADU Contractor in Los Angeles - LEVEL UP',
    description: 'Learn how to choose the most reliable ADU contractor in Los Angeles. Level Up Contractor guides homeowners through permits, design, and construction for safe, compliant, and high-value ADUs.' },
  { path: '/painting-kitchen-cabinets-pros-cons-how-to-know-if-its-the-right-choice-for-your-home/', label: 'Painting Kitchen Cabinets: Pros, Cons & How to Know If It’s the Right Choice for Your Home', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Painting Kitchen Cabinets: Pros, Cons & How to Know If It’s the Right Choice for Your Home - LEVEL UP',
    description: 'Refresh your kitchen with painted cabinets in Los Angeles. Learn the pros, cons, and tips from Level Up Contractor to decide if it’s the right upgrade for your home.' },
  { path: '/bathroom-upgrades-that-add-the-most-value-to-los-angeles-homes/', label: 'Bathroom Upgrades That Add the Most Value to Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Bathroom Upgrades That Add the Most Value to Los Angeles Homes - LEVEL UP',
    description: 'Boost your Los Angeles home’s value with smart bathroom upgrades. Learn which renovations deliver the highest ROI and how Level Up Contractor helps homeowners remodel efficiently.' },
  { path: '/2026-kitchen-remodeling-trends-top-5-ideas-for-modern-la-homes/', label: '2026 Kitchen Remodeling Trends: Top 5 Ideas for Modern LA Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: '2026 Kitchen Remodeling Trends: Top 5 Ideas for Modern LA Homes - LEVEL UP',
    description: 'Discover the top 2026 kitchen remodeling trends for modern Los Angeles homes. Level Up Contractor shares expert tips on smart kitchens, sustainable design, and luxury finishes.' },
  { path: '/home-remodeling-trends-la-county-residents-should-watch-in-2026/', label: 'Home Remodeling Trends LA County Residents Should Watch in 2026', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Home Remodeling Trends LA County Residents Should Watch in 2026 - LEVEL UP',
    description: 'Discover the top home remodeling trends for LA County in 2026—including smart tech, flexible design, energy efficiency and natural materials—with insights from Level Up Contractor.' },
  { path: '/innovative-home-remodeling-techniques-to-future-proof-your-los-angeles-property/', label: 'Innovative Home Remodeling Techniques to Future-Proof Your Los Angeles Property', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Innovative Home Remodeling Techniques to Future-Proof Your Los Angeles Property - LEVEL UP',
    description: 'Discover innovative home remodeling techniques to future-proof your Los Angeles property. Level Up Contractor specializes in energy efficiency, ADUs, fire-resistant design, and 3D visualization.' },
  { path: '/see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction/', label: 'See Your Remodel in 3D with Level Up Contractor: Visualize Your Dream Home Before Construction', parent: '/blog/', template: 'post', confirmed: true,
    title: 'See Your Remodel in 3D with Level Up Contractor: Visualize Your Dream Home Before Construction - LEVEL UP',
    description: 'Visualize your Los Angeles remodel before construction with 3D design from Level Up Contractor. Make confident decisions for kitchens, bathrooms, and whole-home projects.' },
  { path: '/top-kitchen-design-ideas-for-2026-smart-stylish-and-functional-spaces/', label: 'Top Kitchen Design Ideas for 2026: Smart, Stylish, and Functional Spaces', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Top Kitchen Design Ideas for 2026: Smart, Stylish, and Functional Spaces - LEVEL UP',
    description: 'Discover the top kitchen design ideas for 2026 in Los Angeles. Level Up Contractor combines smart layouts, sustainable materials, and 3D visualization to create stylish, functional kitchens.' },
  { path: '/navigating-contractor-selection-after-a-fire-what-los-angeles-homeowners-should-know/', label: 'Navigating Contractor Selection After a Fire: What Los Angeles Homeowners Should Know', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Navigating Contractor Selection After a Fire: What Los Angeles Homeowners Should Know - LEVEL UP',
    description: 'Recovering from the Pacific Palisades fire? Learn how to choose the right contractor for rebuilding your Los Angeles home. From Title 24 and LADBS permits to fire-resistant design, here’s what every homeowner should know.' },
  { path: '/adding-an-adu-to-your-multi-family-property-in-los-angeles-how-to-generate-more-income/', label: 'Adding an ADU to Your Multi-Family Property in Los Angeles: How to Generate More Income', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Adding an ADU to Your Multi-Family Property in Los Angeles: How to Generate More Income - LEVEL UP',
    description: 'Learn how to add an ADU to your multi-family property in Los Angeles to generate more income. Discover regulations, costs, and how Level Up Contractor simplifies the process.' },
  { path: '/top-home-builders-in-los-angeles-why-la-construction-sets-the-standard/', label: 'Top Home Builders in Los Angeles: Why LA Construction Sets the Standard', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Top Home Builders in Los Angeles: Why LA Construction Sets the Standard - LEVEL UP',
    description: 'Discover why Los Angeles home builders set the national standard. Learn how Level Up Contractor delivers quality, sustainability, and innovation in every build.' },
  { path: '/pinterest-inspired-home-design-trends-2026-fresh-ideas-for-kitchens-bathrooms-and-living-spaces/', label: 'Pinterest-Inspired Home Design Trends 2026: Fresh Ideas for Kitchens, Bathrooms, and Living Spaces', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Pinterest-Inspired Home Design Trends 2026: Fresh Ideas for Kitchens, Bathrooms, and Living Spaces - LEVEL UP',
    description: 'Explore Pinterest-inspired home design trends for 2026. Discover fresh ideas for kitchens, bathrooms, and living spaces with Level Up Contractor, Los Angeles’ trusted remodeling experts.' },
  { path: '/10-space-saving-kitchen-design-hacks-perfect-for-small-los-angeles-homes/', label: '10 Space-Saving Kitchen Design Hacks Perfect for Small Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: '10 Space-Saving Kitchen Design Hacks Perfect for Small Los Angeles Homes - LEVEL UP',
    description: 'Transform your small Los Angeles kitchen with 10 space-saving design hacks. Discover smart layouts, storage ideas, and energy-efficient upgrades with expert remodeling tips.' },
  { path: '/beyond-restoration-fire-resistant-design-to-protect-los-angeles-homes-after-the-pacific-palisades-fire/', label: 'Beyond Restoration: Fire-Resistant Design to Protect Los Angeles Homes After the Pacific Palisades Fire', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Beyond Restoration: Fire-Resistant Design to Protect Los Angeles Homes After the Pacific Palisades Fire - LEVEL UP',
    description: 'Protect your Los Angeles home after the Pacific Palisades fire with fire-resistant design. Learn how Level Up Contractor helps homeowners rebuild smarter, safer, and stronger with proven strategies.' },
  { path: '/essential-los-angeles-remodeling-permits-every-homeowner-needs-and-how-contractors-handle-them/', label: 'Essential Los Angeles Remodeling Permits Every Homeowner Needs (And How Contractors Handle Them)', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Essential Los Angeles Remodeling Permits Every Homeowner Needs (And How Contractors Handle Them) - LEVEL UP',
    description: 'Discover the essential remodeling permits every Los Angeles homeowner needs. Learn how contractors handle LADBS approvals, Title 24 compliance, and inspections.' },
  { path: '/los-angeles-wildfire-recovery-rebuilding-your-home-after-the-pacific-palisades-fire-we-take-care-of-everything/', label: 'Los Angeles Wildfire Recovery: Rebuilding Your Home After the Pacific Palisades Fire – We Take Care of Everything', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Los Angeles Wildfire Recovery: Rebuilding Your Home After the Pacific Palisades Fire – We Take Care of Everything - LEVEL UP',
    description: 'Recovering from the Pacific Palisades fire? Learn how Level Up Contractor helps Los Angeles homeowners rebuild safer, smarter, and fully code-compliant—from insurance to fire-resistant design.' },
  { path: '/transforming-bedrooms-in-los-angeles-remodel-ideas-for-comfort-and-function/', label: 'Transforming Bedrooms in Los Angeles: Remodel Ideas for Comfort and Function', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Transforming Bedrooms in Los Angeles: Remodel Ideas for Comfort and Function - LEVEL UP',
    description: 'Discover bedroom remodel ideas in Los Angeles for comfort and function. Learn how Level Up Contractor can help you transform your space with storage, lighting, and luxury features.' },
  { path: '/los-angeles-kitchen-remodels-space-saving-designs-that-work/', label: 'Los Angeles Kitchen Remodels: Space-Saving Designs That Work', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Los Angeles Kitchen Remodels: Space-Saving Designs That Work - LEVEL UP',
    description: 'Discover space-saving kitchen remodel designs in Los Angeles. Learn smart layouts, storage solutions, and design tips to make small kitchens stylish and functional.' },
  { path: '/garage-conversions-vs-new-adus-what-works-best-in-los-angeles/', label: 'Garage Conversions vs. New ADUs: What Works Best in Los Angeles?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Garage Conversions vs. New ADUs: What Works Best in Los Angeles? - LEVEL UP',
    description: 'Discover whether a garage conversion or new ADU is the best choice for your Los Angeles property. Learn the pros, cons, and key factors to consider before starting your project.' },
  { path: '/adu-builder-los-angeles-how-to-maximize-your-property-value/', label: 'ADU Builder Los Angeles: How to Maximize Your Property Value', parent: '/blog/', template: 'post', confirmed: true,
    title: 'ADU Builder Los Angeles: How to Maximize Your Property Value - LEVEL UP',
    description: 'Maximize your property value with ADU remodeling in Los Angeles. Hire licensed contractors for design, permits, energy-efficient upgrades, and home additions.' },
  { path: '/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/', label: 'Kitchen Remodeling in Los Angeles: Trends, Layouts, and Timeless Design Tips', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Kitchen Remodeling in Los Angeles: Trends, Layouts, and Timeless Design Tips - LEVEL UP',
    description: 'Discover the latest kitchen remodeling trends, layout ideas, and timeless tips tailored for Los Angeles homes. Learn about permits, budgeting, and creating a kitchen that’s stylish, functional, and compliant.' },
  { path: '/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/', label: 'The Ultimate Guide to Building an ADU in Los Angeles Without the Stress', parent: '/blog/', template: 'post', confirmed: true,
    title: 'The Ultimate Guide to Building an ADU in Los Angeles Without the Stress - LEVEL UP',
    description: 'Planning to build an ADU in Los Angeles? Learn everything you need to know about regulations, design, budgeting, and the construction process to build your perfect accessory dwelling unit without stress.' },
  { path: '/backyard-remodels-in-la-design-secrets-for-creating-your-perfect-outdoor-escape/', label: 'Backyard Remodels in LA: Design Secrets for Creating Your Perfect Outdoor Escape', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Backyard Remodels in LA: Design Secrets for Creating Your Perfect Outdoor Escape - LEVEL UP',
    description: 'Discover expert design secrets for backyard remodels in Los Angeles. Learn how to create a stylish, functional, and sustainable outdoor space tailored to LA’s climate and lifestyle.' },
  { path: '/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/', label: 'The Step-by-Step Home Remodeling Checklist for Los Angeles Residents', parent: '/blog/', template: 'post', confirmed: true,
    title: 'The Step-by-Step Home Remodeling Checklist for Los Angeles Residents - LEVEL UP',
    description: 'Planning a home remodel in Los Angeles? Follow this step-by-step checklist to stay organized, manage permits, hire the right contractor, and complete your renovation stress-free.' },
  { path: '/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/', label: 'Avoid These Costly Remodeling Mistakes Every Los Angeles Homeowner Should Know', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Avoid These Costly Remodeling Mistakes Every Los Angeles Homeowner Should Know - LEVEL UP',
    description: 'Learn the top remodeling mistakes Los Angeles homeowners make—and how to avoid them. From permits to budgeting, ensure your Los Angeles renovation is smooth and stress-free.' },
  { path: '/why-general-remodeling-is-a-smart-move-for-la-homeowners/', label: 'Why General Remodeling Is a Smart Move for LA Homeowners', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Why General Remodeling Is a Smart Move for LA Homeowners - LEVEL UP',
    description: 'With rising home values and evolving lifestyle needs, general remodeling has become more than just a cosmetic upgrade—it\'s a strategic investment for Los' },
  { path: '/smart-room-additions-that-add-real-value-to-la-homes/', label: 'Smart Room Additions That Add Real Value to LA Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Smart Room Additions That Add Real Value to LA Homes - LEVEL UP',
    description: 'In a city like Los Angeles, space is both a luxury and an opportunity. Room additions are one of the most strategic ways to expand your home’s functionality' },
  { path: '/modern-backyard-remodeling-ideas-for-los-angeles-homes/', label: 'Modern Backyard Remodeling Ideas for Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Modern Backyard Remodeling Ideas for Los Angeles Homes - LEVEL UP',
    description: 'Los Angeles homeowners are maximizing every inch of their properties—and that includes outdoor spaces. Backyard remodels are becoming a top priority in 2025,' },
  { path: '/what-to-know-before-building-an-adu-in-los-angeles/', label: 'What to Know Before Building an ADU in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'What to Know Before Building an ADU in Los Angeles - LEVEL UP',
    description: 'Accessory Dwelling Units (ADUs) are one of the hottest trends in Los Angeles real estate. Whether you\'re looking to house family members, earn passive income,' },
  { path: '/minimalist-design-ideas-for-full-home-remodels-in-los-angeles/', label: 'Minimalist Design Ideas for Full Home Remodels in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Minimalist Design Ideas for Full Home Remodels in Los Angeles - LEVEL UP',
    description: 'Minimalism is more than a trend—it\'s a lifestyle. In 2025, Los Angeles homeowners are embracing minimalist design to transform their entire homes. A full home' },
  { path: '/what-to-know-before-remodeling-a-bathroom-in-los-angeles/', label: 'What to Know Before Remodeling a Bathroom in Los Angeles', parent: '/blog/', template: 'post', confirmed: true,
    title: 'What to Know Before Remodeling a Bathroom in Los Angeles - LEVEL UP',
    description: 'Why are you remodeling? Are you fixing layout issues, increasing comfort, or adding resale value? Clarifying your goals helps create a space that delivers' },
  { path: '/2025-kitchen-remodel-trends-for-los-angeles-homes/', label: '2025 Kitchen Remodel Trends for Los Angeles Homes', parent: '/blog/', template: 'post', confirmed: true,
    title: '2025 Kitchen Remodel Trends for Los Angeles Homes - LEVEL UP',
    description: 'If your kitchen no longer works for your lifestyle, remodeling it can transform the way your entire home feels and functions. In Los Angeles—where space,' },
  { path: '/10-kitchen-remodel-ideas-for-la-homes-that-add-value/', label: '10 Kitchen Remodel Ideas for LA Homes That Add Value', parent: '/blog/', template: 'post', confirmed: true,
    title: '10 Kitchen Remodel Ideas for LA Homes That Add Value - LEVEL UP',
    description: 'If you\'re planning a kitchen remodel in Los Angeles, 2025 is the perfect time to go beyond basic changes. While it might be tempting to swap out fixtures or' },
  { path: '/how-to-plan-a-bathroom-remodel-in-los-angeles-2025-guide/', label: 'How to Plan a Bathroom Remodel in Los Angeles (2025 Guide)', parent: '/blog/', template: 'post', confirmed: true,
    title: 'How to Plan a Bathroom Remodel in Los Angeles (2025 Guide) - LEVEL UP',
    description: 'Planning a bathroom remodel in Los Angeles in 2025 requires smart planning, attention to detail, and working with the right contractor. With California’s' },
  { path: '/bathroom-remodeling-in-los-angeles-a-smart-upgrade-for-comfort-and-value/', label: 'Bathroom Remodeling in Los Angeles: A Smart Upgrade for Comfort and Value', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Bathroom Remodeling in Los Angeles: A Smart Upgrade for Comfort and Value - LEVEL UP',
    description: 'When it comes to home improvements in Los Angeles, bathroom remodeling is one of the most impactful changes you can make. At Level Up Contractor, we’ve helped' },
  { path: '/concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway/', label: 'Concrete vs. Pavers: What Los Angeles Homeowners Should Know Before Upgrading Their Backyard or Driveway', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Concrete vs. Pavers: What Los Angeles Homeowners Should Know Before Upgrading Their Backyard or Driveway - LEVEL UP',
    description: 'When it comes to backyard remodeling or driveway installation in Los Angeles, one of the first decisions homeowners face is whether to go with concrete or' },
  { path: '/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/', label: 'Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life - LEVEL UP',
    description: 'Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life In Los Angeles, backyards are more than just open spaces—they’re extensions of your home, your lifestyle, and your personality. At Level Up Contractor Inc., we specialize in turning everyday outdoor spaces into custom-built environments that elevate comfort, beauty, and functionality.' },
  { path: '/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/', label: 'Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum? - LEVEL UP',
    description: 'Patios and Decks are perfect for making the most of your outdoor space. They allow you to enjoy your home’s natural surroundings while still feeling cozy and' },
  { path: '/adu-room-addition-garage-conversions-in-los-angeles-west-hills/', label: 'ADU | Room Addition | Garage Conversions in Los Angeles & West Hills', parent: '/blog/', template: 'post', confirmed: true,
    title: 'ADU | Room Addition | Garage Conversions in Los Angeles & West Hills - LEVEL UP',
    description: 'Have you ever looked at your backyard or garage and thought, “I could really do something with this space?” You’re not alone. Many homeowners across Los' },
  { path: '/after-fire-rebuilding-homes-los-angeles/', label: 'Los Angeles Wildfires: The Damage Is Real', parent: '/blog/', template: 'post', confirmed: true,
    title: 'Los Angeles Wildfires: The Damage Is Real',
    description: 'Discover expert fire damage restoration in Los Angeles County. Level Up Contractor specializes in wildfire recovery, home rebuilding, and restoring peace of mind.' },
];

/** URLs the new site does not keep: one explicit 301 each (dist/_redirects). */
// prettier-ignore
export const redirects: readonly Redirect[] = [
  { from: '/cost-estimate-adu/', to: '/adu-contractor-los-angeles/', confirmed: false, why: 'Cost calculator: out of scope (no prices).' },
  { from: '/cost-estimate-room-addition/', to: '/room-addition-los-angeles/', confirmed: false, why: 'Cost calculator: out of scope (no prices).' },
  { from: '/kitchen-cost-calculator/', to: '/kitchen-remodeling-los-angeles/', confirmed: false, why: 'Cost calculator: out of scope (no prices).' },
  { from: '/bathroom-remodel-cost-estimator/', to: '/bathroom-remodeling-los-angeles/', confirmed: false, why: 'Cost calculator: out of scope (no prices).' },
  { from: '/pictures/', to: '/gallery/', confirmed: false, why: 'Near-duplicate of /gallery/ (same 201 images, ~94% same text), both indexable.' },
  { from: '/category/bathroom-remodeling/bathroom-remodeling-bathroom-remodeling/', to: '/category/bathroom-remodeling/', confirmed: true, why: 'noindex, 0 posts.' },
  { from: '/category/diy-projects/', to: '/blog/', confirmed: true, why: 'noindex, 0 posts, not in the sitemap.' },
  { from: '/category/project-spotlights/', to: '/blog/', confirmed: true, why: 'noindex, 0 posts, not in the sitemap.' },
  { from: '/tag/full-home-remodeling/', to: '/category/full-home-remodeling/', confirmed: true, why: 'Only tag on the site; 0 posts; noindex.' },
  { from: '/author/admin/', to: '/blog/', confirmed: true, why: 'Author archive; noindex; not in the sitemap.' },
  { from: '/author/muhit/', to: '/blog/', confirmed: true, why: 'Author archive; noindex; not in the sitemap.' },
  { from: '/feed/', to: '/feed.xml', confirmed: true, why: 'WordPress feed address; the RSS is built as /feed.xml (integrations/hosting.mjs), Pages serves a folder only as HTML.' },
  { from: '/sitemap.xml', to: '/sitemap_index.xml', confirmed: true, why: 'WordPress core sitemap address; Yoast already redirected it to the index, which is built at the same path.' },
  { from: '/home/', to: '/', confirmed: true, why: 'Slug of the WordPress front page; keep the redirect.' },
  { from: '/garage-conversion-contractor/', to: '/garage-conversion-los-angeles/', confirmed: true, why: 'Fix the link in the new menu; add the 301 to catch any outside links to it.' },
];

// — Which pages exist: the page files under src/pages, as Astro routes them ('_' files and
//   folders are not pages). Only the file names are read (the ?raw loaders are never called).
//   Outside Vite (plain Node) nothing counts as built. —
const pageFiles: string[][] = (() => {
  let files: string[] = [];
  try {
    files = Object.keys(import.meta.glob('/src/pages/**/*.{astro,md,mdx,html}', { query: '?raw' }));
  } catch {
    files = [];
  }
  return files
    .map((f) => f.replace(/^\/src\/pages\//, '').replace(/\.(astro|mdx?|html)$/, '').split('/'))
    .filter((segs) => !segs.some((s) => s.startsWith('_')))
    .map((segs) => (segs[segs.length - 1] === 'index' ? segs.slice(0, -1) : segs));
})();

// — The paged lists (spec 3.7): 10 posts per page, counted from the blog collection's files (only
//   the fields read here are imported). Outside Vite nothing is paged. —
type PostFields = PostLike & { draft: boolean };
const allPosts: PostFields[] = (() => {
  try {
    const categories = import.meta.glob<string[]>('/src/content/blog/*.json', { eager: true, import: 'categories' });
    const drafts = import.meta.glob<boolean>('/src/content/blog/*.json', { eager: true, import: 'draft' });
    const slugs = import.meta.glob<string>('/src/content/blog/*.json', { eager: true, import: 'slug' });
    const titles = import.meta.glob<string>('/src/content/blog/*.json', { eager: true, import: 'title' });
    const dates = import.meta.glob<string>('/src/content/blog/*.json', { eager: true, import: 'date' });
    const featured = import.meta.glob<PostLike['featured']>('/src/content/blog/*.json', { eager: true, import: 'featured' });
    const edits = import.meta.glob<PostLike['edits']>('/src/content/blog/*.json', { eager: true, import: 'edits' });
    return Object.keys(categories).map((f) => ({
      slug: slugs[f],
      title: titles[f],
      date: new Date(dates[f]),
      categories: categories[f] ?? [],
      featured: featured[f],
      edits: edits[f] ?? [],
      draft: drafts[f] === true,
    }));
  } catch {
    return [];
  }
})();
const posts = allPosts.filter((p) => !p.draft);
const pagesOf = (e: Entry): Entry[] => {
  const n = e.path === '/blog/' ? posts.length : e.template === 'category' ? posts.filter((p) => p.categories.includes(e.label)).length : 0;
  return Array.from({ length: Math.max(0, Math.ceil(n / PER_PAGE) - 1) }, (_, i) => ({
    ...e,
    path: `${e.path}page/${i + 2}/`,
    parent: e.path,
    title: `${e.title} – Page ${i + 2}`,
    page: i + 2,
  }));
};

const segsOf = (path: string) => path.split('/').filter(Boolean);
/** Does a page file (its path segments, src/pages-relative) render this entry? Static segments
 *  match themselves; `[<template>]` matches any one segment of an entry of that template; a
 *  trailing `[...page]` matches nothing or `page/<n>`. */
const builds = (file: string[], e: Entry) => {
  const segs = segsOf(e.path);
  const paged = file[file.length - 1] === '[...page]';
  const head = paged ? file.slice(0, -1) : file;
  if (segs.length < head.length) return false;
  const tail = segs.slice(head.length);
  if (paged ? !(tail.length === 0 || (tail.length === 2 && tail[0] === 'page' && /^\d+$/.test(tail[1]))) : tail.length) return false;
  return head.every((f, i) => f === segs[i] || f === `[${e.template}]`);
};

// — What this round's data is ready for (src/data/scope.ts) —
/** Services with a fill: the file names in src/data/fills/ (never loaded here). */
const fills: Set<string> = (() => {
  try {
    return new Set(Object.keys(import.meta.glob('/src/data/fills/*.ts')).map((f) => f.replace(/^.*\/|\.ts$/g, '')).filter((s) => !s.startsWith('_')));
  } catch {
    return new Set<string>();
  }
})();
/** Posts held whole (spec Q8: a holds entry with neither a block nor an FAQ item), by slug. The
 *  holds files are plain data (`import type` only), so loading them here makes no cycle. */
const heldWhole: Set<string> = (() => {
  try {
    const files = import.meta.glob<{ page?: string; block?: number; faq?: number[] }[] | undefined>(['/src/data/holds/*.ts', '!/src/data/holds/index.ts', '!/src/data/holds/_*.ts'], { eager: true, import: 'holds' });
    const out = new Set<string>();
    for (const [f, holds] of Object.entries(files)) {
      const own = f.replace(/^.*\/|\.ts$/g, '');
      for (const h of holds ?? []) {
        if (h.block !== undefined || h.faq !== undefined) continue;
        out.add(!h.page ? own : h.page.startsWith('/') ? segsOf(h.page).join('-') : h.page);
      }
    }
    return out;
  } catch {
    return new Set<string>();
  }
})();
/** The posts on the built list pages: the list as the blog orders it (rules.ts), its first
 *  LIST_PAGES_BUILT pages. */
const builtPosts: Set<string> = (() => {
  const listed = posts.filter((p) => !heldWhole.has(p.slug));
  return new Set(listOrder(listed, pickFeatured(listed)).slice(0, LIST_PAGES_BUILT * PER_PAGE).map((p) => `/${p.slug}/`));
})();
/** Of what a dynamic route could render, is this entry built this round? */
const inScope = (e: Entry): boolean => {
  if (e.template === 'service') return fills.has(segsOf(e.path).join('-'));
  if (e.template === 'subgallery') return GALLERIES_BUILT.includes(e.path);
  if (e.template === 'post') return builtPosts.has(e.path);
  if (e.template === 'blog' && e.page) return e.page <= LIST_PAGES_BUILT;
  return true;
};
const dynamic = (file: string[]) => file.some((s) => s.startsWith('['));

export const routes: readonly Route[] = entries
  .flatMap((e) => [e, ...pagesOf(e)])
  .map((e) => Object.freeze({ ...e, built: pageFiles.some((f) => builds(f, e) && (!dynamic(f) || inScope(e))) }));

const byPath = new Map(routes.map((r) => [r.path, r]));

// — Checks (a broken map fails the build) —
{
  const fail = (msg: string) => {
    throw new Error(`src/data/routes.ts: ${msg}`);
  };
  if (byPath.size !== routes.length) fail('duplicate paths');
  for (const r of routes) {
    if (!/^\/([a-z0-9-]+\/)*$/.test(r.path)) fail(`bad path ${r.path} (lowercase, both slashes)`);
    if (r.parent !== null && !byPath.has(r.parent)) fail(`${r.path}: unknown parent ${r.parent}`);
    if (!r.label) fail(`${r.path}: no label`);
    // never a price or a ranking claim in what the head shows (posts keep their own titles)
    if (/\$\s?\d|#\s?1\b|\bno\.?\s?1\b|\bnumber one\b|\btop[- ]rated\b|\bpremier\b/i.test(`${r.title} ${r.description}`)) fail(`${r.path}: a price or ranking claim in the title or description`);
  }
  const from = new Set<string>();
  for (const x of redirects) {
    if (from.has(x.from)) fail(`two redirects from ${x.from}`);
    from.add(x.from);
    if (byPath.has(x.from)) fail(`${x.from} is both a page and a redirect`);
    // (a target ending in .xml is a file the build writes, not a page: the feed, the sitemap index)
    if (!byPath.has(x.to) && !/\.xml$/.test(x.to)) fail(`redirect ${x.from} → ${x.to}: unknown target`);
  }
}

/** The route of a path; fails the build for a path that is not in the map (a typo, a dead link). */
export function route(path: string): Route {
  const r = byPath.get(path);
  if (!r) throw new Error(`src/data/routes.ts: no route ${path} (paths end with '/')`);
  return r;
}

/** Every route of a template, in map order (menu order for services, locations…); the paged
 *  lists' pages 2…N are left out (filter `routes` by `page` for them). */
export const routesOf = (template: Template): Route[] => routes.filter((r) => r.template === template && !r.page);

/** Pages directly under a page (services of /our-services/, sub-galleries of /gallery/…); the
 *  paged lists' pages 2…N are left out. */
export const childrenOf = (path: string): Route[] => routes.filter((r) => r.parent === path && !r.page);

/** Breadcrumb trail from the home to the page (both included). A paged list's page 2…N stands for
 *  its list: its trail ends at the list's first page (no label repeated). */
export function trail(path: string): Route[] {
  const out: Route[] = [];
  const at = route(path);
  for (let r: Route | null = at.page && at.parent ? route(at.parent) : at; r; r = r.parent === null ? null : route(r.parent)) out.unshift(r);
  return out;
}

/**
 * getStaticPaths for a dynamic route named after its template, e.g. src/pages/[post].astro:
 * `export const getStaticPaths = () => staticPathsOf('post');` then `Astro.props.route`.
 */
export const staticPathsOf = (template: Template) =>
  routesOf(template).map((r) => ({ params: { [template]: segsOf(r.path).at(-1) as string }, props: { route: r } }));

/**
 * A link to a page that may not be built yet: its path once it is, `fallback` until then
 * (e.g. href('/contact-us/', '/#contact')). Never links into a missing page.
 */
export function href(path: string, fallback: string): string {
  return route(path).built ? path : fallback;
}
