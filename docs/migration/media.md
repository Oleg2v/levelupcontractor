# Photos for the migrated pages and posts

Web-ready copies of the photos used by the 20 pages and 88 posts, made from the original uploads on levelupcontractor.com. The pages' photos and the posts' featured images come from the scrape; the photos inside the posts that the scrape missed were downloaded once, on December 1, 2026 (see [Blog inline photos](#blog-inline-photos-downloaded-on-december-1-2026)). Each photo is stored once, under `src/assets/photos/site/<group>/`, and every page or post that shows it points at the same file.

## Settings

- sharp 0.35.6 (libvips 8.18), one image at a time, libvips concurrency 1.
- Auto-rotated from EXIF, converted to sRGB, all metadata stripped (EXIF, GPS, XMP, ICC).
- Longest edge at most 2400 px for heroes, gallery photos and featured images; 1800 px for photos used only inside blog posts (`blog/inline`). A photo that appears inside a post and also in a gallery, on a page or as a featured image is stored once, at up to 2400 px. Smaller originals are never enlarged.
- JPEG, mozjpeg, quality 82. Transparent PNG screenshots are flattened on white.
- File names: `<WordPress media id>-<original file name>.jpg`, so every file traces back to the media library.
- One letterboxed photo (923 living-room-1-1, 800x600 with black bars) is cropped to its picture (800x536).

## Size

**235 files, 70.2 MB** (originals: 319 MB).

| Group | Files | MB |
|---|---:|---:|
| `about` | 5 | 0.9 |
| `blog/featured` | 26 | 10.2 |
| `blog/inline` | 25 | 7.2 |
| `gallery/adu` | 24 | 6.3 |
| `gallery/backyard-remodeling` | 53 | 23.4 |
| `gallery/bathroom-remodeling` | 34 | 6.7 |
| `gallery/general-remodeling` | 27 | 5.2 |
| `gallery/kitchen-remodeling` | 12 | 2.5 |
| `gallery/room-addition` | 18 | 4.9 |
| `services/adu-contractor-los-angeles` | 2 | 0.5 |
| `services/backyard-remodeling` | 1 | 0.7 |
| `services/bathroom-remodeling-los-angeles` | 2 | 0.2 |
| `services/general-contractor-los-angeles` | 2 | 0.1 |
| `services/kitchen-remodeling-los-angeles` | 2 | 0.3 |
| `services/our-services` | 2 | 1.0 |

Groups follow where a photo first belongs: a gallery category if it is in a gallery, else the service page, About, Contact, blog featured, and `blog/inline` for photos that appear only inside posts. The `contact` group is empty: the Contact header photo is also a gallery photo and is stored there once.

## Excluded photos

Not used anywhere on the new site.

| Media id | File | Why | Where it was used |
|---:|---|---|---|
| 366 | 366-backyard-pool.webp | small 300x200 stock-looking image (backyard-pool.webp) | backyard-remodeling, gallery, garage-conversion-los-angeles |
| 367 | 367-bathroom.webp | small 300x200 stock-looking image (bathroom.webp) | bathroom-remodeling-gallery, bathroom-remodeling-gallery hero, gallery |
| 615 | 615-dot-img.webp | template decoration (dot pattern), not a photo | about-us (decoration next to the CEO card) |
| 961 | 961-featured_media-2.jpg | stock- or AI-looking rock garden, 640x480; About testimonial photo | about-us |
| 983 | 983-Blog-bg.webp | stock- or AI-looking Tudor manor (not Los Angeles, not a Level Up project); About testimonial photo and /blog/ header | about-us, blog hero |
| 4291 | 4291-60c877945a404bc1954863194e76beb6.webp | AI-edited copy of gallery photo 2429 (backyard-gallery-25): the three workers in the original are removed and the gap filled in, and it is enlarged 4x to 8000x6000 with no camera data | /choosing-the-right-patio-cover-wood-alumawood-or-aluminum |
| 4545 | 4545-Garage-Conversion-Contractor-img.jpg | Freepik stock photo (EXIF/XMP copyright "Freepik Company S.L."), not a Level Up project | garage-conversion-los-angeles hero |
| 5320 | 5320-20210608_235012_66627-1.jpg | 3D render with a third-party watermark ("Amit Ovadia Design") | /how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes featured, /see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction |
| 5329 | 20210608_235012_66636.jpg | render from the same "Amit Ovadia Design" series as 5320 and 5330 (and not downloaded) | /how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes, /see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction |
| 5330 | 5330-20210608_235012_66633.jpg | 3D render with a third-party watermark ("Amit Ovadia Design") | /how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes, /see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction featured |
| 7434 | Signs-Its-Time-to-Remodel-Your-Home-in-Los-Angeles.png | AI-looking photoreal render at 1376x768 with the Level Up logo, not a verifiable project photo | /signs-its-time-to-remodel-your-home-in-los-angeles |
| 7435 | 7435-Signs-Its-Time-to-Remodel-Your-Home-in-Los-Angeles-3.png | AI-looking photoreal render at 1376x768 (typical image-generator size), not a verifiable project photo | /signs-its-time-to-remodel-your-home-in-los-angeles featured |
| 7543 | 7543-Gemini_Generated_Image_bazagpbazagpbaza.png | AI-generated (file name Gemini_Generated_Image_bazagpbazagpbaza.png; Level Up logo composited on an AI kitchen) | /how-long-does-a-kitchen-remodel-take-in-los-angeles featured |
| 7544 | Gemini_Generated_Image_hvh1zshvh1zshvh1.png | AI-generated (file name Gemini_Generated_Image_hvh1zshvh1zshvh1.png; Level Up logo composited on an AI kitchen) | /how-long-does-a-kitchen-remodel-take-in-los-angeles |
| 8380 | 8380-Kitchen-Flooring-Options-for-Los-Angeles-Homes.png | promo graphic: title text over an AI-looking kitchen render | /the-best-kitchen-flooring-options-for-los-angeles-homes featured |
| 8476 | 8476-Modern-Full-Home-Remodeling-Ideas-for-Los-Angeles-Homes.png | promo graphic: title text and AI-looking interior renders | /modern-full-home-remodeling-ideas-for-los-angeles-homes featured |
| 8510 | 8510-Is-a-Room-Addition-Worth-It-in-Los-Angeles.png | promo graphic: title text over an AI-looking house render | /is-a-room-addition-worth-it-in-los-angeles featured |
| 8563 | 8563-How-to-Increase-Home-Value-With-a-Full-Remodel-in-Los-Angeles.jpg | AI-looking photoreal render at 1376x768 with the Level Up logo pasted in | /how-to-increase-home-value-with-a-full-remodel-in-los-angeles featured |
| 8648 | 8648-How-to-Maximize-ROI-With-an-ADU-in-Los-Angeles.png | promo graphic with a price printed on it ("$1,500–$2,500") | /how-to-maximize-roi-with-an-adu-in-los-angeles featured |

Also not used (rule 7, hidden on every device in WordPress): the About team headshots (586-590), the "Meet Our Partners" review-site logos (458-463) and the About background 126 (126 is still used as the visible Our Services header). The site logos (75, 76) are not needed: the repo has the vector logo.

## Replacements, pending Ray

Where a page or post lost its header or featured photo, a replacement was chosen from your own project photos of the same topic, preferring one the live site already uses for that topic. Each one is marked `"replacement": true` in the JSON.

| Page or post | Original | Replacement | Why this photo |
|---|---:|---:|---|
| `/garage-conversion-los-angeles/` (hero) | 4545 | 2550 | original hero 4545 is a Freepik stock photo; 2550 (adu_gallery-10) is the photo the live site uses for its garage-conversion article |
| `/gallery/` (blocks[4]) | 367 | 4860 | card photo 367 (bathroom.webp, 300x200) is stock-looking; 4860 is the bathroom photo the live site uses on its Our Services "Bathroom Remodeling" card |
| `/bathroom-remodeling-gallery/` (hero) | 367 | 124 | original hero 367 (bathroom.webp, 300x200) is stock-looking; 124 is the bathroom service page hero |
| `/blog/` (hero) | 983 | 4785 | original header 983 (Blog-bg) is a stock-looking manor; 4785 is a full-size project photo the live site uses on the ADU page, in two galleries and as a blog featured image |
| `/how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes/` (featured) | 5320 | 2547 | original 5320 is a 3D render with a third-party watermark ("Amit Ovadia Design"); 2547 shows Level Up's own stamped plan set (design before construction), from the live ADU gallery |
| `/how-long-does-a-kitchen-remodel-take-in-los-angeles/` (featured) | 7543 | 4950 | original 7543 is AI-generated (Gemini_Generated_Image_…); 4950 (finished kitchen) is the photo the live site uses for its kitchen-remodeling article |
| `/how-to-increase-home-value-with-a-full-remodel-in-los-angeles/` (featured) | 8563 | 1824 | original 8563 is an AI-looking render; 1824 (whole-home remodel living room) is the photo the live site uses on its "General Remodeling" cards |
| `/how-to-maximize-roi-with-an-adu-in-los-angeles/` (featured) | 8648 | 2548 | original 8648 is a promo graphic with "$1,500–$2,500" printed on it; 2548 (finished detached ADU) is the photo the live site uses for its ADU-income article |
| `/is-a-room-addition-worth-it-in-los-angeles/` (featured) | 8510 | 2467 | original 8510 is a promo graphic over an AI-looking render; 2467 (finished room addition) is in the live room-addition gallery |
| `/modern-full-home-remodeling-ideas-for-los-angeles-homes/` (featured) | 8476 | 2482 | original 8476 is a promo collage of AI-looking renders; 2482 (remodeled house entry) is in the live general-remodeling gallery |
| `/see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction/` (featured) | 5330 | 2547 | original 5330 is a 3D render with a third-party watermark ("Amit Ovadia Design"); 2547 shows Level Up's own stamped plan set (design before construction), from the live ADU gallery |
| `/signs-its-time-to-remodel-your-home-in-los-angeles/` (featured) | 7435 | 4776 | original 7435 is an AI-looking render; 4776 (whole-home remodel) is the photo the live site uses for its full-home-remodel article |
| `/the-best-kitchen-flooring-options-for-los-angeles-homes/` (featured) | 8380 | 1819 | original 8380 is a promo graphic over an AI-looking kitchen; 1819 (finished kitchen, floor visible) is the live "Kitchen Remodeling" card photo |

About page reviews: the photos next to the reviews by Gena F. (983) and Erna R. (961) are removed with no replacement (they are not header or featured photos); those two reviews show without a photo. The photos next to Susan R. and Aleksei D. are kept (stored as their full-size originals 2551 and 4785).

## Blog inline photos downloaded on December 1, 2026

The scrape downloaded the pages' photos and the posts' featured images, but not the photos inside the posts: 52 photo uses (42 files) in 38 posts were missing. A one-time download of exactly those files was allowed. On December 1, 2026, `scripts/content/migrate/fetch_inline.py` fetched them from levelupcontractor.com/wp-content/uploads/: plain GET requests, one at a time and at least one second apart, 42 requests in all (42 × HTTP 200), and no other URL. Where WordPress keeps a downscaled `-scaled` copy, the unscaled original upload was taken (29 of 42). The files then went through the same steps as every other photo: duplicates, exclusions, alt text and the settings above.

- 51 of the 52 uses are back in their posts, at their original places.
- 25 photos are new files in `blog/inline` (7.2 MB, longest edge at most 1800 px).
- 23 uses show a photo that is already stored: the same photo uploaded again under another media id (one is a screenshot of another downloaded photo). They point at that file instead of a second copy. Where the download is the larger file, the stored photo is kept, because it is already at the 2400 px cap.
- Not used (1 use, in `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/`): 4291 60c877945a404bc1954863194e76beb6.webp, AI-edited copy of gallery photo 2429 (backyard-gallery-25): the three workers in the original are removed and the gap filled in, and it is enlarged 4x to 8000x6000 with no camera data. It is listed with the excluded photos above.
- Used, rights to confirm: 4247 Custom-wood-patio-with-lattice-roof.jpg: its EXIF and XMP data name "German Prokopev" as artist and copyright holder (a photographer, not a stock agency; no visible watermark). The web copy carries no metadata.
- In 3 posts an inline photo is the post's featured photo again, as on the live site: a re-upload under another media id (the migration drops a body photo only when it has the featured image's own media id): `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` (4459, restored now), `/upgrading-your-bathroom-without-overhaul-strategic-remodel-tips-for-los-angeles/` (4860), `/what-to-know-before-remodeling-a-bathroom-in-los-angeles/` (2349). The post template can skip an inline photo whose file is the featured one.

| Media id | Downloaded file | Size | Now | Posts |
|---:|---|---|---|---|
| 920 | bed_room-2.webp | 800x600 | same photo as 5044, `blog/featured/5044-whatsapp-image-2024-07-27-at-12-50-00-pm-2.jpg` | `/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/` |
| 921 | bed_room-4.webp | 800x600 | same photo as 2497, `gallery/room-addition/2497-room-addition-gallery-16.jpg` | `/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/`, `/transforming-bedrooms-in-los-angeles-remodel-ideas-for-comfort-and-function/` |
| 3761 | LevelUp-58-1-1-1.jpg | 5626x3751 | same photo as 4785, `gallery/adu/4785-levelup-58.jpg` | `/adu-room-addition-garage-conversions-in-los-angeles-west-hills/` |
| 4221 | Solid-wood-patio-cover-Landscape.jpg | 4000x3000 | new file `blog/inline/4221-solid-wood-patio-cover-landscape.jpg` (1800x1350) | `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` |
| 4229 | Solid_Alumawood_Patio_cover.jpg | 4032x3024 | new file `blog/inline/4229-solid-alumawood-patio-cover.jpg` (1800x1350) | `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` |
| 4247 | Custom-wood-patio-with-lattice-roof.jpg | 7008x4672 | new file `blog/inline/4247-custom-wood-patio-with-lattice-roof.jpg` (1800x1200) | `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` |
| 4251 | Solid-black-and-white-alumawood-patio-color.jpg | 4000x3000 | new file `blog/inline/4251-solid-black-and-white-alumawood-patio-color.jpg` (1800x1350) | `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` |
| 4291 | 60c877945a404bc1954863194e76beb6.webp | 8000x6000 | not used (excluded) | `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` |
| 4460 | 20250610_123016-1-1.jpg | 4000x3000 | same photo as 4459, `blog/featured/4459-20250610-123016-1.jpg` | `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` |
| 4471 | 20250610_123045-1-2.jpg | 4000x3000 | new file `blog/inline/4471-20250610-123045-1-2.jpg` (1350x1800) | `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` |
| 4503 | 20211013_113822.jpg | 4000x3000 | new file `blog/inline/4503-20211013-113822.jpg` (1800x1350) | `/concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway/` |
| 4563 | kitchen-1.jpeg | 1600x1066 | same photo as 1968, `gallery/adu/1968-kitchen-1.jpg` | `/10-space-saving-kitchen-design-hacks-perfect-for-small-los-angeles-homes/`, `/kitchen-remodeling-in-los-angeles-creative-storage-solutions-for-modern-homes/`, `/lighting-and-color-upgrades-that-transform-los-angeles-interiors/` |
| 4570 | Bathroom-1.jpeg | 1600x1066 | same photo as 4587, `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | `/los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling/`, `/small-bathroom-remodeling-in-los-angeles-how-to-get-big-results/` |
| 4578 | DSC0383.jpg | 5859x3953 | new file `blog/inline/4578-dsc0383.jpg` (1800x1214) | `/bathroom-remodeling-in-los-angeles-a-smart-upgrade-for-comfort-and-value/`, `/modern-vs-traditional-remodeling-styles-in-los-angeles-homes/` |
| 4588 | Bathroom-2.jpeg | 1600x1066 | same photo as 4860, `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | `/california-casual-interior-design-modern-renovation-ideas-for-la-homeowners/`, `/innovative-home-remodeling-techniques-to-future-proof-your-los-angeles-property/` |
| 4620 | Screenshot-2025-07-25-at-4.06.18-AM.png | 1068x1428 | same photo as 4949, `blog/inline/4949-los-angeles-kitchen-level-up-contractor-1.jpg` | `/10-kitchen-remodel-ideas-for-la-homes-that-add-value/` |
| 4778 | 20240919_164110.jpg | 4000x3000 | new file `blog/inline/4778-20240919-164110.jpg` (1800x1350) | `/minimalist-design-ideas-for-full-home-remodels-in-los-angeles/` |
| 4787 | LevelUp-44-1.jpg | 5683x3789 | same photo as 2551, `gallery/adu/2551-adu-gallery-11.jpg` | `/what-to-know-before-building-an-adu-in-los-angeles/` |
| 4788 | LevelUp-49.jpg | 3789x5683 | same photo as 2554, `gallery/adu/2554-adu-gallery-15.jpg` | `/what-to-know-before-building-an-adu-in-los-angeles/` |
| 4809 | IMG_2400-1.jpg | 3787x2840 | new file `blog/inline/4809-img-2400-1.jpg` (1800x1350) | `/modern-backyard-remodeling-ideas-for-los-angeles-homes/` |
| 4811 | IMG_2402-1-5.03.23-AM.jpg | 3795x2846 | new file `blog/inline/4811-img-2402-1-5-03-23-am.jpg` (1800x1350) | `/modern-backyard-remodeling-ideas-for-los-angeles-homes/`, `/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/` |
| 4841 | 20240903_150103-1.jpg | 4000x3000 | new file `blog/inline/4841-20240903-150103-1.jpg` (1350x1800) | `/why-general-remodeling-is-a-smart-move-for-la-homeowners/` |
| 4863 | los-angeles-home-remodeling-level-up-general-remodeling.png | 2080x1166 | new file `blog/inline/4863-los-angeles-home-remodeling-level-up-general-remodeling.jpg` (1800x1009) | `/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/` |
| 4867 | los-angeles-home-remodeling-level-up-general-remodeling-copy.png | 4032x2276 | new file `blog/inline/4867-los-angeles-home-remodeling-level-up-general-remodeling-copy.jpg` (1800x1016) | `/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/` |
| 4881 | los-angeles-home-remodeling-level-up-contractor.jpg | 3060x4080 | new file `blog/inline/4881-los-angeles-home-remodeling-level-up-contractor.jpg` (1350x1800) | `/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/` |
| 4883 | los-angeles-home-remodeling-level-up-contractor-1.jpg | 4000x3000 | new file `blog/inline/4883-los-angeles-home-remodeling-level-up-contractor-1.jpg` (1350x1800) | `/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/` |
| 4898 | los-angeles—backyard-home-remodeling-level-up-contractor.jpg | 4000x3000 | new file `blog/inline/4898-los-angeles-backyard-home-remodeling-level-up-contractor.jpg` (1800x1350) | `/backyard-remodels-in-la-design-secrets-for-creating-your-perfect-outdoor-escape/` |
| 4900 | los-angeles—backyard-remodeling-level-up-contractor.jpg | 4000x3000 | new file `blog/inline/4900-los-angeles-backyard-remodeling-level-up-contractor.jpg` (1800x1350) | `/popular-backyard-upgrades-for-la-homes/` |
| 4923 | los-angeles-adu-level-up-contractor.jpg | 5239x3493 | same photo as 2548, `gallery/adu/2548-adu-gallery-8.jpg` | `/hidden-potential-turning-underused-la-properties-into-income-generating-adus/`, `/how-to-choose-the-most-reliable-adu-contractor-in-los-angeles/`, `/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/` |
| 4925 | los-angeles—adu-level-up-contractor-1.jpg | 5529x3686 | same photo as 4924, `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | `/adu-layout-and-design-tips-for-los-angeles-homeowners-maximize-usable-space/` |
| 4926 | los-angeles-adu-level-up-contractor-1-1.jpg | 5626x3751 | same photo as 4785, `gallery/adu/4785-levelup-58.jpg` | `/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/` |
| 4948 | los-angeles-kitchen-level-up-contractor.jpeg | 4032x3024 | same photo as 7865, `blog/featured/7865-choosing-a-kitchen-remodel-contractor-in-los-angeles-what-yo.jpg` | `/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/` |
| 4949 | los-angeles-kitchen-level-up-contractor-1.jpeg | 4032x3024 | new file `blog/inline/4949-los-angeles-kitchen-level-up-contractor-1.jpg` (1350x1800) | `/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/` |
| 5067 | Screenshot-2023-07-28-at-9.07.59-PM.png | 2078x1172 | new file `blog/inline/5067-screenshot-2023-07-28-at-9-07-59-pm.jpg` (1800x1015) | `/whole-home-remodel-mistakes-los-angeles-homeowners-should-avoid/` |
| 5429 | DSC0009.jpg | 6000x4000 | new file `blog/inline/5429-dsc0009.jpg` (1800x1200) | `/2026-kitchen-remodeling-trends-top-5-ideas-for-modern-la-homes/` |
| 5465 | Screenshot-2025-11-25-at-3.07.10-AM-1.jpg | 766x1364 | new file `blog/inline/5465-screenshot-2025-11-25-at-3-07-10-am-1.jpg` (766x1364) | `/bathroom-upgrades-that-add-the-most-value-to-los-angeles-homes/` |
| 5626 | 20220220_121504.jpg | 4000x3000 | new file `blog/inline/5626-20220220-121504.jpg` (1800x1350) | `/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/` |
| 6979 | WhatsApp-Image-2024-07-27-at-12.50.05-PM-2.jpeg | 1600x1066 | new file `blog/inline/6979-whatsapp-image-2024-07-27-at-12-50-05-pm-2.jpg` (1600x1066) | `/5-remodeling-projects-that-add-the-most-value-in-los-angeles/`, `/7-signs-your-los-angeles-home-needs-a-full-remodel/` |
| 7026 | e2251c81-cb51-40ea-9e90-f5b3fe76dba7.jpg | 3000x4000 | new file `blog/inline/7026-e2251c81-cb51-40ea-9e90-f5b3fe76dba7.jpg` (1350x1800) | `/is-building-an-adu-in-los-angeles-worth-it/` |
| 7409 | Full-home-remodeling-los-angeles.webp | 2560x1920 | same photo as 2486, `gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg` | `/how-much-does-home-remodeling-cost-in-los-angeles/` |
| 7410 | Full-Home-renovation.webp | 800x533 | same photo as 1824, `gallery/general-remodeling/1824-5-general-remodeling.jpg` | `/how-much-does-home-remodeling-cost-in-los-angeles/` |
| 7422 | 2026-05-11.jpg | 573x573 | new file `blog/inline/7422-2026-05-11.jpg` (573x573) | `/adu-vs-garage-conversion-in-los-angeles-which-is-better-for-your-property/` |

Before the download, two inline photos had already been recovered: their 300 px previews match photos that the scrape had downloaded (4638 → 4631 and 6978 → 2095, correlation 0.99 or higher), so that original is used.

## Re-uploads shown once

The same photo was uploaded several times under different media ids (re-encodes, downscaled or letterboxed copies). Each is stored once, as the largest original, and every use points at it. Exception: 4787, 4788, 4923, 4948, downloaded on December 1, are larger than the stored originals, but those are already stored at the 2400 px cap, so the stored files were kept.

| Used as | Stored as | Size of the stored file |
|---|---|---|
| 915 915-living-room-1.webp (800x600) | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | 800x536 |
| 2416 2416-backyard-gallery-12.webp (2000x1500) | `gallery/backyard-remodeling/1821-3-backyard.jpg` | 2400x1800 |
| 2054 2054-Room-addition-after-1.webp (2000x1500) | `services/our-services/1822-4-1-room-addition.jpg` | 2400x1800 |
| 2078 2078-ADU-after-2.webp (2231x1382) | `gallery/adu/1823-4-2-adu.jpg` | 2400x1486 |
| 2549 2549-adu_gallery-9.webp (2231x1382) | `gallery/adu/1823-4-2-adu.jpg` | 2400x1486 |
| 2490 2490-room_addition_gallery-9-1.webp (800x533) | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | 1600x1066 |
| 7410 7410-Full-Home-renovation.webp (800x533, downloaded on December 1) | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | 1600x1066 |
| 7904 7904-Best-Patio-Remodeling-Ideas-for-Your-Los-Angeles-Home.webp (800x533) | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | 1600x1066 |
| 4563 4563-kitchen-1.jpeg (1600x1066, downloaded on December 1) | `gallery/adu/1968-kitchen-1.jpg` | 1600x1066 |
| 2541 2541-adu_gallery-1.webp (2000x1500) | `gallery/adu/2076-adu-after-1.jpg` | 2000x1500 |
| 2498 2498-room_addition_gallery-17.webp (800x533) | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | 1600x1066 |
| 6978 WhatsApp-Image-2024-07-27-at-12.50.01-PM-1.jpeg (1600x1066, never downloaded; matched by its preview) | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | 1600x1066 |
| 4734 4734-Screenshot-2025-07-29-at-7.31.49-AM-1.png (2152x1426) | `gallery/bathroom-remodeling/2349-bathroom-gallery-2.jpg` | 2400x1600 |
| 2055 2055-Room-addition-before-1.webp (2000x1500) | `gallery/room-addition/2461-room-addition-gallery-1.jpg` | 2000x1500 |
| 7409 7409-Full-home-remodeling-los-angeles.webp (2560x1920, downloaded on December 1) | `gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg` | 2400x1800 |
| 921 921-bed_room-4.webp (800x600, downloaded on December 1) | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | 800x533 |
| 2343 2343-Kitchen-Gallery-14.webp (2016x1512) | `gallery/general-remodeling/2504-room-addition-gallery-23.jpg` | 2016x1512 |
| 7885 7885-How-Much-Does-It-Cost-to-Convert-a-Garage-Into-an-ADU-in-Los-Angeles.webp (2000x1500) | `gallery/adu/2546-adu-gallery-6.jpg` | 2000x1500 |
| 4923 4923-los-angeles-adu-level-up-contractor.jpg (5239x3493, downloaded on December 1) | `gallery/adu/2548-adu-gallery-8.jpg` | 2400x1600 |
| 880 880-adu-30-e1731698981960.webp (800x532) | `gallery/adu/2551-adu-gallery-11.jpg` | 2400x1600 |
| 4787 4787-LevelUp-44-1.jpg (5683x3789, downloaded on December 1) | `gallery/adu/2551-adu-gallery-11.jpg` | 2400x1600 |
| 7872 7872-Should-You-Remodel-Before-Selling-Your-Los-Angeles-Home-What-Actually-Adds-Value.webp (2560x1707) | `gallery/adu/2551-adu-gallery-11.jpg` | 2400x1600 |
| 4788 4788-LevelUp-49.jpg (3789x5683, downloaded on December 1) | `gallery/adu/2554-adu-gallery-15.jpg` | 1600x2400 |
| 2077 2077-ADU-Before-1-.webp (2000x1500) | `gallery/adu/2562-adu-gallery-23.jpg` | 2000x1500 |
| 2432 2432-backyard-gallery-28.webp (2000x1500) | `gallery/backyard-remodeling/4217-26.jpg` | 2400x1800 |
| 4460 4460-20250610_123016-1-1.jpg (4000x3000, downloaded on December 1) | `blog/featured/4459-20250610-123016-1.jpg` | 1800x2400 |
| 2352 2352-bathroom_gallery-5.webp (2876x1917) | `gallery/bathroom-remodeling/4568-dsc0413.jpg` | 2400x1600 |
| 2369 2369-bathroom_gallery-22.webp (800x533) | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | 1600x1066 |
| 4570 4570-Bathroom-1.jpeg (1600x1066, downloaded on December 1) | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | 1600x1066 |
| 4638 Screenshot-2025-07-26-at-8.15.49-AM.png (2548x1416, never downloaded; matched by its preview) | `blog/featured/4631-screenshot-2023-08-04-at-3-28-59-pm-07-08-2023-13-20-25-391.jpg` | 2400x1348 |
| 4882 4882-los-angeles-home-remodeling-level-up-1.jpg (4000x3000) | `blog/featured/4776-20240919-163936-1.jpg` | 2400x1800 |
| 885 885-adu-33-e1731698926763.webp (800x533) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 2500 2500-room_addition_gallery-19.webp (2813x1876) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 2552 2552-adu_gallery-12.webp (2813x1876) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 3761 3761-LevelUp-58-1-1-1.jpg (5626x3751, downloaded on December 1) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 4922 4922-los-angeles-adu-level-up-contractor-.jpg (5626x3751) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 4926 4926-los-angeles-adu-level-up-contractor-1-1.jpg (5626x3751, downloaded on December 1) | `gallery/adu/4785-levelup-58.jpg` | 2400x1600 |
| 5630 5630-IMG_2401.jpg (3706x2780) | `blog/featured/4810-img-2401-1-5-03-23-am.jpg` | 2400x1800 |
| 1820 1820-2-Bathroom-remodeling.webp (1600x1066) | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | 1600x1066 |
| 2370 2370-bathroom_gallery-23.webp (800x533) | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | 1600x1066 |
| 4588 4588-Bathroom-2.jpeg (1600x1066, downloaded on December 1) | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | 1600x1066 |
| 7590 7590-Planning-a-Bathroom-Remodel-in-Los-Angeles-Here-Is-How-Long-It-Takes.jpeg (1600x1066) | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | 1600x1066 |
| 3823 3823-LevelUp-27.jpg (5529x3686) | `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | 2400x1600 |
| 4925 4925-los-angeles—adu-level-up-contractor-1.jpg (5529x3686, downloaded on December 1) | `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | 2400x1600 |
| 4620 4620-Screenshot-2025-07-25-at-4.06.18-AM.png (1068x1428, downloaded on December 1) | `blog/inline/4949-los-angeles-kitchen-level-up-contractor-1.jpg` | 1350x1800 |
| 2699 2699-IMG_7085-2.webp (1920x1440) | `gallery/kitchen-remodeling/4950-los-angeles-kitchen-level-up-contractor.jpg` | 2400x1800 |
| 920 920-bed_room-2.webp (800x600, downloaded on December 1) | `blog/featured/5044-whatsapp-image-2024-07-27-at-12-50-00-pm-2.jpg` | 1600x1066 |
| 1839 1839-Kitchen_Remodeling_A.webp (2400x1600) | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | 2400x1600 |
| 4948 4948-los-angeles-kitchen-level-up-contractor.jpeg (4032x3024, downloaded on December 1) | `blog/featured/7865-choosing-a-kitchen-remodel-contractor-in-los-angeles-what-yo.jpg` | 2400x1800 |

## Small photos in use

Under 1600 px on the long side. They are used as on the live site but will look soft in large layouts.

| Media id | File | Size |
|---:|---|---|
| 2445 | `gallery/backyard-remodeling/2445-backyard-gallery-41.jpg` | 320x240 |
| 2493 | `gallery/room-addition/2493-room-addition-gallery-12-1.jpg` | 233x415 |
| 2495 | `gallery/room-addition/2495-room-addition-gallery-14-1.jpg` | 234x417 |
| 2471 | `gallery/room-addition/2471-room-addition-gallery-11.jpg` | 235x418 |
| 2472 | `gallery/room-addition/2472-room-addition-gallery-12.jpg` | 236x418 |
| 2473 | `gallery/room-addition/2473-room-addition-gallery-13.jpg` | 235x419 |
| 7422 | `blog/inline/7422-2026-05-11.jpg` | 573x573 |
| 767 | `gallery/bathroom-remodeling/767-bathroom-2.jpg` | 800x600 |
| 923 | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | 800x536 |
| 2446 | `gallery/backyard-remodeling/2446-backyard-gallery-42.jpg` | 600x800 |
| 2489 | `gallery/general-remodeling/2489-room-addition-gallery-8-1.jpg` | 800x533 |
| 2491 | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | 800x533 |
| 2494 | `gallery/general-remodeling/2494-room-addition-gallery-13-1.jpg` | 800x533 |
| 2496 | `gallery/general-remodeling/2496-room-addition-gallery-15.jpg` | 800x533 |
| 2497 | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | 800x533 |
| 2499 | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | 800x533 |
| 2362 | `gallery/bathroom-remodeling/2362-bathroom-gallery-15.jpg` | 853x477 |
| 2097 | `gallery/general-remodeling/2097-general-remodeling-after-2.jpg` | 948x572 |
| 2098 | `services/general-contractor-los-angeles/2098-general-remodeling-before-2.jpg` | 960x720 |
| 1869 | `about/1869-ceo-e1736529279683.jpg` | 896x988 |
| 2096 | `services/general-contractor-los-angeles/2096-general-remodeling-before-1.jpg` | 1024x683 |
| 2358 | `gallery/bathroom-remodeling/2358-bathroom-gallery-11.jpg` | 1038x584 |
| 2361 | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | 1039x584 |
| 2195 | `services/bathroom-remodeling-los-angeles/2195-bathroom-before-1.jpg` | 609x1079 |
| 2137 | `about/2137-pic-1.jpg` | 1080x1076 |
| 1169 | `about/1169-about-1.jpg` | 1274x717 |
| 2008 | `gallery/backyard-remodeling/2008-backyard-before-1.jpg` | 1277x669 |
| 929 | `gallery/backyard-remodeling/929-backyard-3.jpg` | 1280x720 |
| 936 | `gallery/backyard-remodeling/936-backyard-1.jpg` | 1280x720 |
| 937 | `gallery/backyard-remodeling/937-backyard-2.jpg` | 1280x720 |
| 938 | `gallery/backyard-remodeling/938-backyard-4.jpg` | 1280x720 |
| 939 | `gallery/backyard-remodeling/939-backyard-5.jpg` | 1280x720 |
| 2547 | `gallery/adu/2547-adu-gallery-7.jpg` | 1312x875 |
| 5465 | `blog/inline/5465-screenshot-2025-11-25-at-3-07-10-am-1.jpg` | 766x1364 |
| 5471 | `blog/featured/5471-screenshot-2025-11-25-at-3-02-59-am-1.jpg` | 768x1372 |
| 4619 | `blog/featured/4619-screenshot-2025-07-25-at-4-05-58-am.jpg` | 1070x1426 |

## Alt text

- 198 photo uses keep the WordPress alt text (`"altSource": "wordpress"`), after removing ranking words ("best", "top") and one invisible character. Many are keyword phrases ("kitchen remodeling los angeles"), and some do not match the photo (backyard photos labeled "garage conversion contractor los angeles"); they are kept as WordPress has them until you decide.
- File-name alts ("IMG_2400 (1)", "Screenshot 2025-07-25 at 4.05.58 AM", "los-angeles—kitchen-level-up-contractor") count as missing.
- 439 photo uses had no usable alt. They get a neutral, factual alt from the page topic and position, never a claim, marked `"altSource": "generated"`: gallery photos "<Category> project, photo n of N", before/after photos "<Topic> project, before photo 1 of 2", headers "<Page> page header photo", blog photos "<Post title>, featured photo" or "<Post title>, photo n of N".

<details><summary>Every generated alt</summary>

| Page or post | File | Alt |
|---|---|---|
| `/about-us/` | `about/1869-ceo-e1736529279683.jpg` | Ray Kalini, CEO and Founder |
| `/about-us/` | `about/2137-pic-1.jpg` | About Us, photo 1 of 2 |
| `/about-us/` | `about/2138-pic-2.jpg` | About Us, photo 2 of 2 |
| `/about-us/` | `gallery/adu/2551-adu-gallery-11.jpg` | Photo shown with the review by Susan R. |
| `/about-us/` | `gallery/adu/4785-levelup-58.jpg` | Photo shown with the review by Aleksei D. |
| `/our-services/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Bathroom remodeling project photo |
| `/our-services/` | `services/our-services/1822-4-1-room-addition.jpg` | Room addition project photo |
| `/our-services/` | `gallery/adu/1823-4-2-adu.jpg` | ADU project photo |
| `/our-services/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | General remodeling project photo |
| `/adu-contractor-los-angeles/` | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | ADU page header photo |
| `/room-addition-los-angeles/` | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | Room Addition page header photo |
| `/kitchen-remodeling-los-angeles/` | `gallery/kitchen-remodeling/4950-los-angeles-kitchen-level-up-contractor.jpg` | Kitchen remodeling video cover photo |
| `/backyard-remodeling/` | `gallery/backyard-remodeling/929-backyard-3.jpg` | Backyard Remodeling page header photo |
| `/general-contractor-los-angeles/` | `gallery/adu/4785-levelup-58.jpg` | General Remodeling page header photo |
| `/gallery/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Bathroom remodeling gallery cover photo |
| `/gallery/` | `gallery/backyard-remodeling/939-backyard-5.jpg` | Backyard remodeling gallery cover photo |
| `/gallery/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Room addition gallery cover photo |
| `/gallery/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | General remodeling gallery cover photo |
| `/gallery/` | `gallery/adu/2544-adu-gallery-4.jpg` | ADU gallery cover photo |
| `/gallery/` | `gallery/kitchen-remodeling/1970-20231221-100422.jpg` | Kitchen remodeling project, photo 5 of 13 |
| `/gallery/` | `gallery/kitchen-remodeling/1969-whatsapp-image-2025-01-08-at-3-23.jpg` | Kitchen remodeling project, photo 6 of 13 |
| `/gallery/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | Kitchen remodeling project, photo 8 of 13 |
| `/gallery/` | `gallery/kitchen-remodeling/2341-kitchen-gallery-12.jpg` | Kitchen remodeling project, photo 10 of 13 |
| `/gallery/` | `gallery/kitchen-remodeling/2342-kitchen-gallery-13.jpg` | Kitchen remodeling project, photo 11 of 13 |
| `/gallery/` | `gallery/kitchen-remodeling/2340-kitchen-gallery-11.jpg` | Kitchen remodeling project, photo 12 of 13 |
| `/gallery/` | `gallery/general-remodeling/2504-room-addition-gallery-23.jpg` | Kitchen remodeling project, photo 13 of 13 |
| `/gallery/` | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | Bathroom remodeling project, photo 7 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2368-bathroom-gallery-21.jpg` | Bathroom remodeling project, photo 8 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2367-bathroom-gallery-20.jpg` | Bathroom remodeling project, photo 9 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2366-bathroom-gallery-19.jpg` | Bathroom remodeling project, photo 10 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2365-bathroom-gallery-18.jpg` | Bathroom remodeling project, photo 11 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2364-bathroom-gallery-17.jpg` | Bathroom remodeling project, photo 12 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2363-bathroom-gallery-16.jpg` | Bathroom remodeling project, photo 13 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2362-bathroom-gallery-15.jpg` | Bathroom remodeling project, photo 14 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | Bathroom remodeling project, photo 15 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2360-bathroom-gallery-13.jpg` | Bathroom remodeling project, photo 16 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2359-bathroom-gallery-12.jpg` | Bathroom remodeling project, photo 17 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2358-bathroom-gallery-11.jpg` | Bathroom remodeling project, photo 18 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2357-bathroom-gallery-10.jpg` | Bathroom remodeling project, photo 19 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2356-bathroom-gallery-9.jpg` | Bathroom remodeling project, photo 20 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2355-bathroom-gallery-8.jpg` | Bathroom remodeling project, photo 21 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2354-bathroom-gallery-7.jpg` | Bathroom remodeling project, photo 22 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2353-bathroom-gallery-6.jpg` | Bathroom remodeling project, photo 23 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/4568-dsc0413.jpg` | Bathroom remodeling project, photo 24 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2351-bathroom-gallery-4.jpg` | Bathroom remodeling project, photo 25 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2350-bathroom-gallery-3.jpg` | Bathroom remodeling project, photo 26 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2349-bathroom-gallery-2.jpg` | Bathroom remodeling project, photo 27 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/2348-bathroom-gallery-1.jpg` | Bathroom remodeling project, photo 28 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/850-bathroom-10.jpg` | Bathroom remodeling project, photo 29 of 32 |
| `/gallery/` | `gallery/bathroom-remodeling/767-bathroom-2.jpg` | Bathroom remodeling project, photo 30 of 32 |
| `/gallery/` | `gallery/backyard-remodeling/929-backyard-3.jpg` | Backyard remodeling project, photo 1 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/936-backyard-1.jpg` | Backyard remodeling project, photo 2 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/937-backyard-2.jpg` | Backyard remodeling project, photo 3 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/939-backyard-5.jpg` | Backyard remodeling project, photo 5 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/1821-3-backyard.jpg` | Backyard remodeling project, photo 6 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2405-backyard-gallery-1.jpg` | Backyard remodeling project, photo 10 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2406-backyard-gallery-2.jpg` | Backyard remodeling project, photo 11 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2407-backyard-gallery-3.jpg` | Backyard remodeling project, photo 12 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2408-backyard-gallery-4.jpg` | Backyard remodeling project, photo 13 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2409-backyard-gallery-5.jpg` | Backyard remodeling project, photo 14 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2410-backyard-gallery-6.jpg` | Backyard remodeling project, photo 15 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2411-backyard-gallery-7.jpg` | Backyard remodeling project, photo 16 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2412-backyard-gallery-8.jpg` | Backyard remodeling project, photo 17 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2413-backyard-gallery-9.jpg` | Backyard remodeling project, photo 18 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2414-backyard-gallery-10.jpg` | Backyard remodeling project, photo 19 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2415-backyard-gallery-11.jpg` | Backyard remodeling project, photo 20 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2417-backyard-gallery-13.jpg` | Backyard remodeling project, photo 21 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2418-backyard-gallery-14.jpg` | Backyard remodeling project, photo 22 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2419-backyard-gallery-15.jpg` | Backyard remodeling project, photo 23 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2420-backyard-gallery-16.jpg` | Backyard remodeling project, photo 24 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2421-backyard-gallery-17.jpg` | Backyard remodeling project, photo 25 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2422-backyard-gallery-18.jpg` | Backyard remodeling project, photo 26 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2423-backyard-gallery-19.jpg` | Backyard remodeling project, photo 27 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2424-backyard-gallery-20.jpg` | Backyard remodeling project, photo 28 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2425-backyard-gallery-21.jpg` | Backyard remodeling project, photo 29 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2426-backyard-gallery-22.jpg` | Backyard remodeling project, photo 30 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2427-backyard-gallery-23.jpg` | Backyard remodeling project, photo 31 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2428-backyard-gallery-24.jpg` | Backyard remodeling project, photo 32 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2429-backyard-gallery-25.jpg` | Backyard remodeling project, photo 33 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2430-backyard-gallery-26.jpg` | Backyard remodeling project, photo 34 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2431-backyard-gallery-27.jpg` | Backyard remodeling project, photo 35 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/4217-26.jpg` | Backyard remodeling project, photo 36 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2433-backyard-gallery-29.jpg` | Backyard remodeling project, photo 37 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2434-backyard-gallery-30.jpg` | Backyard remodeling project, photo 38 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2435-backyard-gallery-31.jpg` | Backyard remodeling project, photo 39 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2436-backyard-gallery-32.jpg` | Backyard remodeling project, photo 40 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2437-backyard-gallery-33.jpg` | Backyard remodeling project, photo 41 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2438-backyard-gallery-34.jpg` | Backyard remodeling project, photo 42 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2439-backyard-gallery-35.jpg` | Backyard remodeling project, photo 43 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2440-backyard-gallery-36.jpg` | Backyard remodeling project, photo 44 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2441-backyard-gallery-37.jpg` | Backyard remodeling project, photo 45 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2442-backyard-gallery-38.jpg` | Backyard remodeling project, photo 46 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2443-backyard-gallery-39.jpg` | Backyard remodeling project, photo 47 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2444-backyard-gallery-40.jpg` | Backyard remodeling project, photo 48 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2445-backyard-gallery-41.jpg` | Backyard remodeling project, photo 49 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2446-backyard-gallery-42.jpg` | Backyard remodeling project, photo 50 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2447-backyard-gallery-43.jpg` | Backyard remodeling project, photo 51 of 52 |
| `/gallery/` | `gallery/backyard-remodeling/2448-backyard-gallery-44.jpg` | Backyard remodeling project, photo 52 of 52 |
| `/gallery/` | `gallery/room-addition/2461-room-addition-gallery-1.jpg` | Room addition project, photo 2 of 43 |
| `/gallery/` | `gallery/room-addition/2462-room-addition-gallery-2.jpg` | Room addition project, photo 3 of 43 |
| `/gallery/` | `gallery/room-addition/2463-room-addition-gallery-3.jpg` | Room addition project, photo 4 of 43 |
| `/gallery/` | `gallery/room-addition/2464-room-addition-gallery-4.jpg` | Room addition project, photo 5 of 43 |
| `/gallery/` | `gallery/room-addition/2465-room-addition-gallery-5.jpg` | Room addition project, photo 6 of 43 |
| `/gallery/` | `gallery/room-addition/2466-room-addition-gallery-6.jpg` | Room addition project, photo 7 of 43 |
| `/gallery/` | `gallery/room-addition/2467-room-addition-gallery-7.jpg` | Room addition project, photo 8 of 43 |
| `/gallery/` | `gallery/room-addition/2468-room-addition-gallery-8.jpg` | Room addition project, photo 9 of 43 |
| `/gallery/` | `gallery/room-addition/2469-room-addition-gallery-9.jpg` | Room addition project, photo 10 of 43 |
| `/gallery/` | `gallery/room-addition/2471-room-addition-gallery-11.jpg` | Room addition project, photo 12 of 43 |
| `/gallery/` | `gallery/room-addition/2472-room-addition-gallery-12.jpg` | Room addition project, photo 13 of 43 |
| `/gallery/` | `gallery/room-addition/2473-room-addition-gallery-13.jpg` | Room addition project, photo 14 of 43 |
| `/gallery/` | `gallery/general-remodeling/2484-room-addition-gallery-3-1.jpg` | Room addition project, photo 18 of 43 |
| `/gallery/` | `gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg` | Room addition project, photo 20 of 43 |
| `/gallery/` | `gallery/general-remodeling/2487-room-addition-gallery-6-1.jpg` | Room addition project, photo 21 of 43 |
| `/gallery/` | `gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg` | Room addition project, photo 22 of 43 |
| `/gallery/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Room addition project, photo 24 of 43 |
| `/gallery/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | Room addition project, photo 25 of 43 |
| `/gallery/` | `gallery/general-remodeling/2492-room-addition-gallery-11-1.jpg` | Room addition project, photo 26 of 43 |
| `/gallery/` | `gallery/room-addition/2493-room-addition-gallery-12-1.jpg` | Room addition project, photo 27 of 43 |
| `/gallery/` | `gallery/room-addition/2495-room-addition-gallery-14-1.jpg` | Room addition project, photo 29 of 43 |
| `/gallery/` | `gallery/general-remodeling/2496-room-addition-gallery-15.jpg` | Room addition project, photo 30 of 43 |
| `/gallery/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Room addition project, photo 31 of 43 |
| `/gallery/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | Room addition project, photo 32 of 43 |
| `/gallery/` | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | Room addition project, photo 33 of 43 |
| `/gallery/` | `gallery/adu/4785-levelup-58.jpg` | Room addition project, photo 34 of 43 |
| `/gallery/` | `gallery/general-remodeling/2502-room-addition-gallery-21.jpg` | Room addition project, photo 36 of 43 |
| `/gallery/` | `gallery/general-remodeling/2503-room-addition-gallery-22.jpg` | Room addition project, photo 37 of 43 |
| `/gallery/` | `gallery/general-remodeling/2505-room-addition-gallery-24.jpg` | Room addition project, photo 38 of 43 |
| `/gallery/` | `gallery/general-remodeling/2506-room-addition-gallery-25.jpg` | Room addition project, photo 39 of 43 |
| `/gallery/` | `gallery/general-remodeling/2507-room-addition-gallery-26.jpg` | Room addition project, photo 40 of 43 |
| `/gallery/` | `gallery/general-remodeling/2508-room-addition-gallery-27.jpg` | Room addition project, photo 41 of 43 |
| `/gallery/` | `gallery/general-remodeling/2509-room-addition-gallery-28.jpg` | Room addition project, photo 42 of 43 |
| `/gallery/` | `gallery/general-remodeling/2510-room-addition-gallery-29.jpg` | Room addition project, photo 43 of 43 |
| `/gallery/` | `gallery/adu/2076-adu-after-1.jpg` | ADU project, photo 1 of 22 |
| `/gallery/` | `gallery/adu/2542-adu-gallery-2.jpg` | ADU project, photo 2 of 22 |
| `/gallery/` | `gallery/adu/2543-adu-gallery-3.jpg` | ADU project, photo 3 of 22 |
| `/gallery/` | `gallery/adu/2544-adu-gallery-4.jpg` | ADU project, photo 4 of 22 |
| `/gallery/` | `gallery/adu/2545-adu-gallery-5.jpg` | ADU project, photo 5 of 22 |
| `/gallery/` | `gallery/adu/2546-adu-gallery-6.jpg` | ADU project, photo 6 of 22 |
| `/gallery/` | `gallery/adu/2547-adu-gallery-7.jpg` | ADU project, photo 7 of 22 |
| `/gallery/` | `gallery/adu/2554-adu-gallery-15.jpg` | ADU project, photo 13 of 22 |
| `/gallery/` | `gallery/adu/2555-adu-gallery-16.jpg` | ADU project, photo 14 of 22 |
| `/gallery/` | `gallery/adu/2556-adu-gallery-17.jpg` | ADU project, photo 15 of 22 |
| `/gallery/` | `gallery/adu/2557-adu-gallery-18.jpg` | ADU project, photo 16 of 22 |
| `/gallery/` | `gallery/adu/2558-adu-gallery-19.jpg` | ADU project, photo 17 of 22 |
| `/gallery/` | `gallery/adu/2559-adu-gallery-20.jpg` | ADU project, photo 18 of 22 |
| `/gallery/` | `gallery/adu/2560-adu-gallery-21.jpg` | ADU project, photo 19 of 22 |
| `/gallery/` | `gallery/adu/2561-adu-gallery-22.jpg` | ADU project, photo 20 of 22 |
| `/gallery/` | `gallery/adu/2562-adu-gallery-23.jpg` | ADU project, photo 21 of 22 |
| `/gallery/` | `gallery/adu/2563-adu-gallery-24.jpg` | ADU project, photo 22 of 22 |
| `/adu-gallery/` | `gallery/adu/2076-adu-after-1.jpg` | ADU project, photo 1 of 23 |
| `/adu-gallery/` | `gallery/adu/2560-adu-gallery-21.jpg` | ADU project, photo 3 of 23 |
| `/adu-gallery/` | `gallery/adu/2559-adu-gallery-20.jpg` | ADU project, photo 4 of 23 |
| `/adu-gallery/` | `gallery/adu/2558-adu-gallery-19.jpg` | ADU project, photo 5 of 23 |
| `/adu-gallery/` | `gallery/adu/2557-adu-gallery-18.jpg` | ADU project, photo 6 of 23 |
| `/adu-gallery/` | `gallery/adu/2556-adu-gallery-17.jpg` | ADU project, photo 7 of 23 |
| `/adu-gallery/` | `gallery/adu/2555-adu-gallery-16.jpg` | ADU project, photo 8 of 23 |
| `/adu-gallery/` | `gallery/adu/2554-adu-gallery-15.jpg` | ADU project, photo 9 of 23 |
| `/adu-gallery/` | `gallery/adu/2563-adu-gallery-24.jpg` | ADU project, photo 11 of 23 |
| `/adu-gallery/` | `gallery/adu/2562-adu-gallery-23.jpg` | ADU project, photo 12 of 23 |
| `/adu-gallery/` | `gallery/adu/2561-adu-gallery-22.jpg` | ADU project, photo 13 of 23 |
| `/adu-gallery/` | `gallery/adu/2547-adu-gallery-7.jpg` | ADU project, photo 18 of 23 |
| `/adu-gallery/` | `gallery/adu/2546-adu-gallery-6.jpg` | ADU project, photo 19 of 23 |
| `/adu-gallery/` | `gallery/adu/2545-adu-gallery-5.jpg` | ADU project, photo 20 of 23 |
| `/adu-gallery/` | `gallery/adu/2544-adu-gallery-4.jpg` | ADU project, photo 21 of 23 |
| `/adu-gallery/` | `gallery/adu/2543-adu-gallery-3.jpg` | ADU project, photo 22 of 23 |
| `/adu-gallery/` | `gallery/adu/2542-adu-gallery-2.jpg` | ADU project, photo 23 of 23 |
| `/kitchen-remodeling-gallery/` | `gallery/kitchen-remodeling/4950-los-angeles-kitchen-level-up-contractor.jpg` | Kitchen remodeling project, photo 1 of 10 |
| `/kitchen-remodeling-gallery/` | `gallery/kitchen-remodeling/1969-whatsapp-image-2025-01-08-at-3-23.jpg` | Kitchen remodeling project, photo 4 of 10 |
| `/kitchen-remodeling-gallery/` | `gallery/kitchen-remodeling/1970-20231221-100422.jpg` | Kitchen remodeling project, photo 7 of 10 |
| `/kitchen-remodeling-gallery/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | Kitchen remodeling project, photo 9 of 10 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | Bathroom remodeling project, photo 7 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2368-bathroom-gallery-21.jpg` | Bathroom remodeling project, photo 8 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2367-bathroom-gallery-20.jpg` | Bathroom remodeling project, photo 9 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2366-bathroom-gallery-19.jpg` | Bathroom remodeling project, photo 10 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2365-bathroom-gallery-18.jpg` | Bathroom remodeling project, photo 11 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2364-bathroom-gallery-17.jpg` | Bathroom remodeling project, photo 12 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2363-bathroom-gallery-16.jpg` | Bathroom remodeling project, photo 13 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2362-bathroom-gallery-15.jpg` | Bathroom remodeling project, photo 14 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | Bathroom remodeling project, photo 15 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2360-bathroom-gallery-13.jpg` | Bathroom remodeling project, photo 16 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2359-bathroom-gallery-12.jpg` | Bathroom remodeling project, photo 17 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2358-bathroom-gallery-11.jpg` | Bathroom remodeling project, photo 18 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2357-bathroom-gallery-10.jpg` | Bathroom remodeling project, photo 19 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2356-bathroom-gallery-9.jpg` | Bathroom remodeling project, photo 20 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2355-bathroom-gallery-8.jpg` | Bathroom remodeling project, photo 21 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2354-bathroom-gallery-7.jpg` | Bathroom remodeling project, photo 22 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2353-bathroom-gallery-6.jpg` | Bathroom remodeling project, photo 23 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/4568-dsc0413.jpg` | Bathroom remodeling project, photo 24 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2351-bathroom-gallery-4.jpg` | Bathroom remodeling project, photo 25 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2350-bathroom-gallery-3.jpg` | Bathroom remodeling project, photo 26 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2349-bathroom-gallery-2.jpg` | Bathroom remodeling project, photo 27 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/2348-bathroom-gallery-1.jpg` | Bathroom remodeling project, photo 28 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/850-bathroom-10.jpg` | Bathroom remodeling project, photo 31 of 34 |
| `/bathroom-remodeling-gallery/` | `gallery/bathroom-remodeling/767-bathroom-2.jpg` | Bathroom remodeling project, photo 32 of 34 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/939-backyard-5.jpg` | Backyard Remodeling Gallery page header photo |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2448-backyard-gallery-44.jpg` | Backyard remodeling project, photo 1 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2447-backyard-gallery-43.jpg` | Backyard remodeling project, photo 2 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2446-backyard-gallery-42.jpg` | Backyard remodeling project, photo 3 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2445-backyard-gallery-41.jpg` | Backyard remodeling project, photo 4 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2444-backyard-gallery-40.jpg` | Backyard remodeling project, photo 5 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2443-backyard-gallery-39.jpg` | Backyard remodeling project, photo 6 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2442-backyard-gallery-38.jpg` | Backyard remodeling project, photo 7 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2441-backyard-gallery-37.jpg` | Backyard remodeling project, photo 8 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2440-backyard-gallery-36.jpg` | Backyard remodeling project, photo 9 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2439-backyard-gallery-35.jpg` | Backyard remodeling project, photo 10 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2438-backyard-gallery-34.jpg` | Backyard remodeling project, photo 11 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2437-backyard-gallery-33.jpg` | Backyard remodeling project, photo 12 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2436-backyard-gallery-32.jpg` | Backyard remodeling project, photo 13 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2435-backyard-gallery-31.jpg` | Backyard remodeling project, photo 14 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2434-backyard-gallery-30.jpg` | Backyard remodeling project, photo 15 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2433-backyard-gallery-29.jpg` | Backyard remodeling project, photo 16 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/4217-26.jpg` | Backyard remodeling project, photo 17 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2431-backyard-gallery-27.jpg` | Backyard remodeling project, photo 18 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2430-backyard-gallery-26.jpg` | Backyard remodeling project, photo 19 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2429-backyard-gallery-25.jpg` | Backyard remodeling project, photo 20 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2428-backyard-gallery-24.jpg` | Backyard remodeling project, photo 21 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2427-backyard-gallery-23.jpg` | Backyard remodeling project, photo 22 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2426-backyard-gallery-22.jpg` | Backyard remodeling project, photo 23 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2425-backyard-gallery-21.jpg` | Backyard remodeling project, photo 24 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2424-backyard-gallery-20.jpg` | Backyard remodeling project, photo 25 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2423-backyard-gallery-19.jpg` | Backyard remodeling project, photo 26 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2422-backyard-gallery-18.jpg` | Backyard remodeling project, photo 27 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2421-backyard-gallery-17.jpg` | Backyard remodeling project, photo 28 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2420-backyard-gallery-16.jpg` | Backyard remodeling project, photo 29 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2419-backyard-gallery-15.jpg` | Backyard remodeling project, photo 30 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2418-backyard-gallery-14.jpg` | Backyard remodeling project, photo 31 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2417-backyard-gallery-13.jpg` | Backyard remodeling project, photo 32 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/1821-3-backyard.jpg` | Backyard remodeling project, photo 33 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2415-backyard-gallery-11.jpg` | Backyard remodeling project, photo 34 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2414-backyard-gallery-10.jpg` | Backyard remodeling project, photo 35 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2413-backyard-gallery-9.jpg` | Backyard remodeling project, photo 36 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2412-backyard-gallery-8.jpg` | Backyard remodeling project, photo 37 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2411-backyard-gallery-7.jpg` | Backyard remodeling project, photo 38 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2410-backyard-gallery-6.jpg` | Backyard remodeling project, photo 39 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2409-backyard-gallery-5.jpg` | Backyard remodeling project, photo 40 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2408-backyard-gallery-4.jpg` | Backyard remodeling project, photo 41 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2407-backyard-gallery-3.jpg` | Backyard remodeling project, photo 42 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2406-backyard-gallery-2.jpg` | Backyard remodeling project, photo 43 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/2405-backyard-gallery-1.jpg` | Backyard remodeling project, photo 44 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/939-backyard-5.jpg` | Backyard remodeling project, photo 49 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/937-backyard-2.jpg` | Backyard remodeling project, photo 51 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/936-backyard-1.jpg` | Backyard remodeling project, photo 52 of 53 |
| `/backyard-remodeling-gallery/` | `gallery/backyard-remodeling/929-backyard-3.jpg` | Backyard remodeling project, photo 53 of 53 |
| `/room-addition-gallery/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Room Addition Gallery page header photo |
| `/room-addition-gallery/` | `gallery/room-addition/2462-room-addition-gallery-2.jpg` | Room addition project, photo 2 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2463-room-addition-gallery-3.jpg` | Room addition project, photo 3 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2464-room-addition-gallery-4.jpg` | Room addition project, photo 4 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2465-room-addition-gallery-5.jpg` | Room addition project, photo 6 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2469-room-addition-gallery-9.jpg` | Room addition project, photo 8 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2468-room-addition-gallery-8.jpg` | Room addition project, photo 9 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2467-room-addition-gallery-7.jpg` | Room addition project, photo 10 of 12 |
| `/room-addition-gallery/` | `gallery/room-addition/2466-room-addition-gallery-6.jpg` | Room addition project, photo 11 of 12 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2510-room-addition-gallery-29.jpg` | General remodeling project, photo 2 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2509-room-addition-gallery-28.jpg` | General remodeling project, photo 3 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2508-room-addition-gallery-27.jpg` | General remodeling project, photo 4 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2507-room-addition-gallery-26.jpg` | General remodeling project, photo 5 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2506-room-addition-gallery-25.jpg` | General remodeling project, photo 6 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2505-room-addition-gallery-24.jpg` | General remodeling project, photo 7 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2504-room-addition-gallery-23.jpg` | General remodeling project, photo 8 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2503-room-addition-gallery-22.jpg` | General remodeling project, photo 9 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2502-room-addition-gallery-21.jpg` | General remodeling project, photo 10 of 38 |
| `/general-remodeling-gallery/` | `gallery/adu/4785-levelup-58.jpg` | General remodeling project, photo 12 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | General remodeling project, photo 13 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | General remodeling project, photo 14 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | General remodeling project, photo 15 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2496-room-addition-gallery-15.jpg` | General remodeling project, photo 16 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2492-room-addition-gallery-11-1.jpg` | General remodeling project, photo 18 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | General remodeling project, photo 19 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | General remodeling project, photo 20 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg` | General remodeling project, photo 22 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2487-room-addition-gallery-6-1.jpg` | General remodeling project, photo 23 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg` | General remodeling project, photo 24 of 38 |
| `/general-remodeling-gallery/` | `gallery/general-remodeling/2484-room-addition-gallery-3-1.jpg` | General remodeling project, photo 26 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2469-room-addition-gallery-9.jpg` | General remodeling project, photo 31 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2468-room-addition-gallery-8.jpg` | General remodeling project, photo 32 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2467-room-addition-gallery-7.jpg` | General remodeling project, photo 33 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2466-room-addition-gallery-6.jpg` | General remodeling project, photo 34 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2465-room-addition-gallery-5.jpg` | General remodeling project, photo 35 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2464-room-addition-gallery-4.jpg` | General remodeling project, photo 36 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2463-room-addition-gallery-3.jpg` | General remodeling project, photo 37 of 38 |
| `/general-remodeling-gallery/` | `gallery/room-addition/2462-room-addition-gallery-2.jpg` | General remodeling project, photo 38 of 38 |
| `/blog/` | `gallery/adu/4785-levelup-58.jpg` | Blog page header photo |
| `/10-kitchen-remodel-ideas-for-la-homes-that-add-value/` | `blog/featured/4619-screenshot-2025-07-25-at-4-05-58-am.jpg` | 10 Kitchen Remodel Ideas for LA Homes That Add Value, featured photo |
| `/10-kitchen-remodel-ideas-for-la-homes-that-add-value/` | `blog/inline/4949-los-angeles-kitchen-level-up-contractor-1.jpg` | 10 Kitchen Remodel Ideas for LA Homes That Add Value, photo 1 of 1 |
| `/10-space-saving-kitchen-design-hacks-perfect-for-small-los-angeles-homes/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | 10 Space-Saving Kitchen Design Hacks Perfect for Small Los Angeles Homes, featured photo |
| `/10-space-saving-kitchen-design-hacks-perfect-for-small-los-angeles-homes/` | `gallery/adu/1968-kitchen-1.jpg` | 10 Space-Saving Kitchen Design Hacks Perfect for Small Los Angeles Homes, photo 1 of 1 |
| `/2025-kitchen-remodel-trends-for-los-angeles-homes/` | `blog/featured/4635-screenshot-2025-07-26-at-8-15-03-am.jpg` | 2025 Kitchen Remodel Trends for Los Angeles Homes, featured photo |
| `/2025-kitchen-remodel-trends-for-los-angeles-homes/` | `blog/featured/4631-screenshot-2023-08-04-at-3-28-59-pm-07-08-2023-13-20-25-391.jpg` | 2025 Kitchen Remodel Trends for Los Angeles Homes, photo 1 of 1 |
| `/2026-kitchen-remodeling-trends-top-5-ideas-for-modern-la-homes/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | 2026 Kitchen Remodeling Trends: Top 5 Ideas for Modern LA Homes, featured photo |
| `/2026-kitchen-remodeling-trends-top-5-ideas-for-modern-la-homes/` | `blog/inline/5429-dsc0009.jpg` | 2026 Kitchen Remodeling Trends: Top 5 Ideas for Modern LA Homes, photo 1 of 1 |
| `/5-remodeling-projects-that-add-the-most-value-in-los-angeles/` | `blog/featured/6976-whatsapp-image-2024-07-27-at-12-50-06-pm-3.jpg` | 5 Remodeling Projects That Add the Most Value in Los Angeles, featured photo |
| `/5-remodeling-projects-that-add-the-most-value-in-los-angeles/` | `blog/inline/6979-whatsapp-image-2024-07-27-at-12-50-05-pm-2.jpg` | 5 Remodeling Projects That Add the Most Value in Los Angeles, photo 1 of 2 |
| `/5-remodeling-projects-that-add-the-most-value-in-los-angeles/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | 5 Remodeling Projects That Add the Most Value in Los Angeles, photo 2 of 2 |
| `/7-signs-your-los-angeles-home-needs-a-full-remodel/` | `blog/featured/6977-whatsapp-image-2024-07-27-at-12-49-59-pm-2.jpg` | 7 Signs Your Los Angeles Home Needs a Full Remodel, featured photo |
| `/7-signs-your-los-angeles-home-needs-a-full-remodel/` | `blog/inline/6979-whatsapp-image-2024-07-27-at-12-50-05-pm-2.jpg` | 7 Signs Your Los Angeles Home Needs a Full Remodel, photo 2 of 2 |
| `/adding-an-adu-to-your-multi-family-property-in-los-angeles-how-to-generate-more-income/` | `gallery/adu/4785-levelup-58.jpg` | Adding an ADU to Your Multi-Family Property in Los Angeles: How to Generate More Income, photo 2 of 2 |
| `/adu-builder-los-angeles-how-to-maximize-your-property-value/` | `gallery/adu/2554-adu-gallery-15.jpg` | ADU Builder Los Angeles: How to Maximize Your Property Value, photo 1 of 1 |
| `/adu-design-mistakes-to-avoid-tips-for-los-angeles-homeowners/` | `blog/featured/3759-levelup-42-1.jpg` | ADU Design Mistakes to Avoid: Tips for Los Angeles Homeowners, featured photo |
| `/adu-design-mistakes-to-avoid-tips-for-los-angeles-homeowners/` | `gallery/adu/2562-adu-gallery-23.jpg` | ADU Design Mistakes to Avoid: Tips for Los Angeles Homeowners, photo 1 of 1 |
| `/adu-layout-and-design-tips-for-los-angeles-homeowners-maximize-usable-space/` | `gallery/adu/4785-levelup-58.jpg` | ADU Layout and Design Tips for Los Angeles Homeowners: Maximize Usable Space, featured photo |
| `/adu-layout-and-design-tips-for-los-angeles-homeowners-maximize-usable-space/` | `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | ADU Layout and Design Tips for Los Angeles Homeowners: Maximize Usable Space, photo 1 of 2 |
| `/adu-room-addition-garage-conversions-in-los-angeles-west-hills/` | `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | ADU | Room Addition | Garage Conversions in Los Angeles & West Hills, featured photo |
| `/adu-room-addition-garage-conversions-in-los-angeles-west-hills/` | `blog/featured/3759-levelup-42-1.jpg` | ADU | Room Addition | Garage Conversions in Los Angeles & West Hills, photo 1 of 2 |
| `/adu-room-addition-garage-conversions-in-los-angeles-west-hills/` | `gallery/adu/4785-levelup-58.jpg` | ADU | Room Addition | Garage Conversions in Los Angeles & West Hills, photo 2 of 2 |
| `/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/` | `blog/featured/4861-los-angeles-home-remodeling-level-up-contractor.jpg` | Avoid These Costly Remodeling Mistakes Every Los Angeles Homeowner Should Know, featured photo |
| `/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/` | `blog/inline/4867-los-angeles-home-remodeling-level-up-general-remodeling-copy.jpg` | Avoid These Costly Remodeling Mistakes Every Los Angeles Homeowner Should Know, photo 1 of 2 |
| `/avoid-these-costly-remodeling-mistakes-every-los-angeles-homeowner-should-know/` | `blog/inline/4863-los-angeles-home-remodeling-level-up-general-remodeling.jpg` | Avoid These Costly Remodeling Mistakes Every Los Angeles Homeowner Should Know, photo 2 of 2 |
| `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` | `blog/featured/4459-20250610-123016-1.jpg` | Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life, featured photo |
| `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` | `blog/inline/4471-20250610-123045-1-2.jpg` | Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life, photo 1 of 2 |
| `/backyard-remodeling-in-los-angeles-bring-your-outdoor-space-to-life/` | `blog/featured/4459-20250610-123016-1.jpg` | Backyard Remodeling in Los Angeles: Bring Your Outdoor Space to Life, photo 2 of 2 |
| `/backyard-remodels-in-la-design-secrets-for-creating-your-perfect-outdoor-escape/` | `blog/featured/4899-los-angeles-backyard-remodeling-level-up-contractor.jpg` | Backyard Remodels in LA: Design Secrets for Creating Your Perfect Outdoor Escape, featured photo |
| `/backyard-remodels-in-la-design-secrets-for-creating-your-perfect-outdoor-escape/` | `blog/inline/4898-los-angeles-backyard-home-remodeling-level-up-contractor.jpg` | Backyard Remodels in LA: Design Secrets for Creating Your Perfect Outdoor Escape, photo 1 of 1 |
| `/bathroom-remodeling-in-los-angeles-a-smart-upgrade-for-comfort-and-value/` | `gallery/bathroom-remodeling/4568-dsc0413.jpg` | Bathroom Remodeling in Los Angeles: A Smart Upgrade for Comfort and Value, featured photo |
| `/bathroom-remodeling-in-los-angeles-a-smart-upgrade-for-comfort-and-value/` | `blog/featured/4569-dsc0397.jpg` | Bathroom Remodeling in Los Angeles: A Smart Upgrade for Comfort and Value, photo 1 of 2 |
| `/bathroom-remodeling-in-los-angeles-a-smart-upgrade-for-comfort-and-value/` | `blog/inline/4578-dsc0383.jpg` | Bathroom Remodeling in Los Angeles: A Smart Upgrade for Comfort and Value, photo 2 of 2 |
| `/bathroom-upgrades-that-add-the-most-value-to-los-angeles-homes/` | `blog/featured/5471-screenshot-2025-11-25-at-3-02-59-am-1.jpg` | Bathroom Upgrades That Add the Most Value to Los Angeles Homes, featured photo |
| `/bathroom-upgrades-that-add-the-most-value-to-los-angeles-homes/` | `blog/inline/5465-screenshot-2025-11-25-at-3-07-10-am-1.jpg` | Bathroom Upgrades That Add the Most Value to Los Angeles Homes, photo 1 of 1 |
| `/beyond-cabinets-and-counters-unexpected-kitchen-upgrades-that-add-value/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | Beyond Cabinets and Counters: Unexpected Kitchen Upgrades That Add Value, featured photo |
| `/california-casual-interior-design-modern-renovation-ideas-for-la-homeowners/` | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | California Casual Interior Design: Modern Renovation Ideas for LA Homeowners, featured photo |
| `/california-casual-interior-design-modern-renovation-ideas-for-la-homeowners/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | California Casual Interior Design: Modern Renovation Ideas for LA Homeowners, photo 1 of 1 |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `gallery/backyard-remodeling/4217-26.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, featured photo |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `blog/inline/4221-solid-wood-patio-cover-landscape.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, photo 1 of 5 |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `blog/inline/4229-solid-alumawood-patio-cover.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, photo 2 of 5 |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `blog/featured/4233-freestanding-solid-stucco-patio-cover-with-shingle-roof.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, photo 3 of 5 |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `blog/inline/4247-custom-wood-patio-with-lattice-roof.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, photo 4 of 5 |
| `/choosing-the-right-patio-cover-wood-alumawood-or-aluminum/` | `blog/inline/4251-solid-black-and-white-alumawood-patio-color.jpg` | Choosing the Right Patio Cover In Los Angeles: Wood, Alumawood, Custom Stucco or Aluminum?, photo 5 of 5 |
| `/closet-and-storage-solutions-remodeling-tips-to-maximize-your-bedroom-space/` | `blog/featured/5044-whatsapp-image-2024-07-27-at-12-50-00-pm-2.jpg` | Closet and Storage Solutions: Remodeling Tips to Maximize Your Bedroom Space, featured photo |
| `/closet-and-storage-solutions-remodeling-tips-to-maximize-your-bedroom-space/` | `gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg` | Closet and Storage Solutions: Remodeling Tips to Maximize Your Bedroom Space, photo 1 of 1 |
| `/concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway/` | `blog/featured/4504-20211113-082047.jpg` | Concrete vs. Pavers: What Los Angeles Homeowners Should Know Before Upgrading Their Backyard or Driveway, featured photo |
| `/concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway/` | `blog/inline/4503-20211013-113822.jpg` | Concrete vs. Pavers: What Los Angeles Homeowners Should Know Before Upgrading Their Backyard or Driveway, photo 1 of 1 |
| `/designing-for-earthquakes-smart-remodeling-choices-in-los-angeles/` | `blog/featured/4838-20240903-150132-18-09-2024-12-19-44-681.jpg` | Designing for Earthquakes: Smart Remodeling Choices in Los Angeles, featured photo |
| `/designing-for-earthquakes-smart-remodeling-choices-in-los-angeles/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Designing for Earthquakes: Smart Remodeling Choices in Los Angeles, photo 1 of 2 |
| `/designing-for-earthquakes-smart-remodeling-choices-in-los-angeles/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | Designing for Earthquakes: Smart Remodeling Choices in Los Angeles, photo 2 of 2 |
| `/essential-los-angeles-remodeling-permits-every-homeowner-needs-and-how-contractors-handle-them/` | `gallery/adu/2554-adu-gallery-15.jpg` | Essential Los Angeles Remodeling Permits Every Homeowner Needs (And How Contractors Handle Them), featured photo |
| `/essential-los-angeles-remodeling-permits-every-homeowner-needs-and-how-contractors-handle-them/` | `gallery/adu/2561-adu-gallery-22.jpg` | Essential Los Angeles Remodeling Permits Every Homeowner Needs (And How Contractors Handle Them), photo 1 of 2 |
| `/essential-questions-to-ask-your-los-angeles-remodeling-contractor/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | Essential Questions to Ask Your Los Angeles Remodeling Contractor, featured photo |
| `/essential-questions-to-ask-your-los-angeles-remodeling-contractor/` | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | Essential Questions to Ask Your Los Angeles Remodeling Contractor, photo 2 of 2 |
| `/fast-track-your-room-addition-in-los-angeles-how-to-pick-the-right-contractor/` | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | Fast-Track Your Room Addition in Los Angeles: How to Pick the Right Contractor, featured photo |
| `/fast-track-your-room-addition-in-los-angeles-how-to-pick-the-right-contractor/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | Fast-Track Your Room Addition in Los Angeles: How to Pick the Right Contractor, photo 1 of 1 |
| `/garage-conversions-in-los-angeles-transform-your-space-into-a-rental-ready-adu/` | `blog/featured/3759-levelup-42-1.jpg` | Garage Conversions in Los Angeles: Transform Your Space Into a Rental-Ready ADU, photo 1 of 2 |
| `/hidden-potential-turning-underused-la-properties-into-income-generating-adus/` | `blog/featured/3759-levelup-42-1.jpg` | Hidden Potential: Turning Underused LA Properties into Income-Generating ADUs, featured photo |
| `/hidden-potential-turning-underused-la-properties-into-income-generating-adus/` | `gallery/adu/2548-adu-gallery-8.jpg` | Hidden Potential: Turning Underused LA Properties into Income-Generating ADUs, photo 1 of 1 |
| `/hire-the-best-los-angeles-contractor-for-your-home-remodeling-project/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Hire the Best Los Angeles Contractor for Your Home Remodeling Project, featured photo |
| `/how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes/` | `gallery/adu/2547-adu-gallery-7.jpg` | How 3D Rendering Helps Los Angeles Homeowners Avoid Remodeling Mistakes, featured photo |
| `/how-long-does-a-kitchen-remodel-take-in-los-angeles/` | `gallery/kitchen-remodeling/4950-los-angeles-kitchen-level-up-contractor.jpg` | How Long Does a Kitchen Remodel Take in Los Angeles?, featured photo |
| `/how-much-does-home-remodeling-cost-in-los-angeles/` | `blog/featured/6977-whatsapp-image-2024-07-27-at-12-49-59-pm-2.jpg` | How Much Does Home Remodeling Cost in Los Angeles?, featured photo |
| `/how-to-choose-the-most-reliable-adu-contractor-in-los-angeles/` | `gallery/adu/2554-adu-gallery-15.jpg` | How to Choose the Most Reliable ADU Contractor in Los Angeles, featured photo |
| `/how-to-choose-the-most-reliable-adu-contractor-in-los-angeles/` | `gallery/adu/2548-adu-gallery-8.jpg` | How to Choose the Most Reliable ADU Contractor in Los Angeles, photo 1 of 1 |
| `/how-to-increase-home-value-with-a-full-remodel-in-los-angeles/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | How to Increase Home Value With a Full Remodel in Los Angeles, featured photo |
| `/how-to-phase-a-whole-home-remodel-in-los-angeles-without-moving-out/` | `services/adu-contractor-los-angeles/923-living-room-1-1.jpg` | How to Phase a Whole-Home Remodel in Los Angeles Without Moving Out, featured photo |
| `/how-to-phase-a-whole-home-remodel-in-los-angeles-without-moving-out/` | `blog/featured/4861-los-angeles-home-remodeling-level-up-contractor.jpg` | How to Phase a Whole-Home Remodel in Los Angeles Without Moving Out, photo 1 of 2 |
| `/how-to-plan-a-bathroom-remodel-in-los-angeles-2025-guide/` | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | How to Plan a Bathroom Remodel in Los Angeles (2025 Guide), featured photo |
| `/how-to-plan-a-bathroom-remodel-in-los-angeles-2025-guide/` | `gallery/bathroom-remodeling/767-bathroom-2.jpg` | How to Plan a Bathroom Remodel in Los Angeles (2025 Guide), photo 1 of 1 |
| `/innovative-home-remodeling-techniques-to-future-proof-your-los-angeles-property/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | Innovative Home Remodeling Techniques to Future-Proof Your Los Angeles Property, featured photo |
| `/innovative-home-remodeling-techniques-to-future-proof-your-los-angeles-property/` | `gallery/general-remodeling/2499-room-addition-gallery-18.jpg` | Innovative Home Remodeling Techniques to Future-Proof Your Los Angeles Property, photo 2 of 3 |
| `/innovative-home-remodeling-techniques-to-future-proof-your-los-angeles-property/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Innovative Home Remodeling Techniques to Future-Proof Your Los Angeles Property, photo 3 of 3 |
| `/interior-remodeling-in-los-angeles-tips-to-maximize-light-and-flow/` | `gallery/bathroom-remodeling/767-bathroom-2.jpg` | Interior Remodeling in Los Angeles: Tips to Maximize Light and Flow, featured photo |
| `/interior-remodeling-in-los-angeles-tips-to-maximize-light-and-flow/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Interior Remodeling in Los Angeles: Tips to Maximize Light and Flow, photo 1 of 2 |
| `/is-a-room-addition-worth-it-in-los-angeles/` | `gallery/room-addition/2467-room-addition-gallery-7.jpg` | Is a Room Addition Worth It in Los Angeles?, featured photo |
| `/is-building-an-adu-in-los-angeles-worth-it/` | `blog/featured/7024-1947509d-cfd4-4307-be89-1c31616f5409.jpg` | Is Building an ADU in Los Angeles Worth It?, featured photo |
| `/is-building-an-adu-in-los-angeles-worth-it/` | `blog/inline/7026-e2251c81-cb51-40ea-9e90-f5b3fe76dba7.jpg` | Is Building an ADU in Los Angeles Worth It?, photo 1 of 1 |
| `/is-it-better-to-renovate-or-rebuild-in-los-angeles-a-cost-comparison-guide/` | `blog/featured/4844-20240903-144717.jpg` | Is It Better to Renovate or Rebuild in Los Angeles? A Cost Comparison Guide, featured photo |
| `/is-it-better-to-renovate-or-rebuild-in-los-angeles-a-cost-comparison-guide/` | `blog/featured/4839-living-room.jpg` | Is It Better to Renovate or Rebuild in Los Angeles? A Cost Comparison Guide, photo 2 of 2 |
| `/kitchen-remodeling-in-los-angeles-creative-storage-solutions-for-modern-homes/` | `gallery/kitchen-remodeling/2340-kitchen-gallery-11.jpg` | Kitchen Remodeling in Los Angeles: Creative Storage Solutions for Modern Homes, featured photo |
| `/kitchen-remodeling-in-los-angeles-creative-storage-solutions-for-modern-homes/` | `gallery/adu/1968-kitchen-1.jpg` | Kitchen Remodeling in Los Angeles: Creative Storage Solutions for Modern Homes, photo 1 of 1 |
| `/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/` | `gallery/kitchen-remodeling/4950-los-angeles-kitchen-level-up-contractor.jpg` | Kitchen Remodeling in Los Angeles: Trends, Layouts, and Timeless Design Tips, featured photo |
| `/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/` | `blog/inline/4949-los-angeles-kitchen-level-up-contractor-1.jpg` | Kitchen Remodeling in Los Angeles: Trends, Layouts, and Timeless Design Tips, photo 1 of 2 |
| `/kitchen-remodeling-in-los-angeles-trends-layouts-and-timeless-design-tips/` | `blog/featured/7865-choosing-a-kitchen-remodel-contractor-in-los-angeles-what-yo.jpg` | Kitchen Remodeling in Los Angeles: Trends, Layouts, and Timeless Design Tips, photo 2 of 2 |
| `/lighting-and-color-upgrades-that-transform-los-angeles-interiors/` | `gallery/general-remodeling/2095-general-remodeling-after-1.jpg` | Lighting and Color Upgrades That Transform Los Angeles Interiors, featured photo |
| `/lighting-and-color-upgrades-that-transform-los-angeles-interiors/` | `blog/featured/4839-living-room.jpg` | Lighting and Color Upgrades That Transform Los Angeles Interiors, photo 1 of 2 |
| `/lighting-and-color-upgrades-that-transform-los-angeles-interiors/` | `gallery/adu/1968-kitchen-1.jpg` | Lighting and Color Upgrades That Transform Los Angeles Interiors, photo 2 of 2 |
| `/los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling/` | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | Los Angeles Home Construction FAQ 2026: Everything Homeowners Should Know Before Remodeling, featured photo |
| `/los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | Los Angeles Home Construction FAQ 2026: Everything Homeowners Should Know Before Remodeling, photo 1 of 2 |
| `/los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling/` | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | Los Angeles Home Construction FAQ 2026: Everything Homeowners Should Know Before Remodeling, photo 2 of 2 |
| `/los-angeles-kitchen-remodels-space-saving-designs-that-work/` | `gallery/kitchen-remodeling/2340-kitchen-gallery-11.jpg` | Los Angeles Kitchen Remodels: Space-Saving Designs That Work, featured photo |
| `/los-angeles-kitchen-remodels-space-saving-designs-that-work/` | `gallery/kitchen-remodeling/2341-kitchen-gallery-12.jpg` | Los Angeles Kitchen Remodels: Space-Saving Designs That Work, photo 1 of 1 |
| `/los-angeles-wildfire-recovery-rebuilding-your-home-after-the-pacific-palisades-fire-we-take-care-of-everything/` | `gallery/room-addition/2463-room-addition-gallery-3.jpg` | Los Angeles Wildfire Recovery: Rebuilding Your Home After the Pacific Palisades Fire – We Take Care of Everything, featured photo |
| `/luxury-bathroom-remodels-in-los-angeles-spa-like-upgrades/` | `blog/featured/4569-dsc0397.jpg` | Luxury Bathroom Remodels in Los Angeles: Spa-Like Upgrades, featured photo |
| `/luxury-bathroom-remodels-in-los-angeles-spa-like-upgrades/` | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | Luxury Bathroom Remodels in Los Angeles: Spa-Like Upgrades, photo 2 of 2 |
| `/maximalism-in-2025-how-bold-interior-design-is-transforming-los-angeles-homes/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Maximalism in 2025: How Bold Interior Design Is Transforming Los Angeles Homes, featured photo |
| `/maximalism-in-2025-how-bold-interior-design-is-transforming-los-angeles-homes/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Maximalism in 2025: How Bold Interior Design Is Transforming Los Angeles Homes, photo 1 of 1 |
| `/minimalist-design-ideas-for-full-home-remodels-in-los-angeles/` | `blog/featured/4776-20240919-163936-1.jpg` | Minimalist Design Ideas for Full Home Remodels in Los Angeles, featured photo |
| `/minimalist-design-ideas-for-full-home-remodels-in-los-angeles/` | `blog/inline/4778-20240919-164110.jpg` | Minimalist Design Ideas for Full Home Remodels in Los Angeles, photo 1 of 1 |
| `/modern-backyard-remodeling-ideas-for-los-angeles-homes/` | `blog/featured/4810-img-2401-1-5-03-23-am.jpg` | Modern Backyard Remodeling Ideas for Los Angeles Homes, featured photo |
| `/modern-backyard-remodeling-ideas-for-los-angeles-homes/` | `blog/inline/4811-img-2402-1-5-03-23-am.jpg` | Modern Backyard Remodeling Ideas for Los Angeles Homes, photo 1 of 2 |
| `/modern-backyard-remodeling-ideas-for-los-angeles-homes/` | `blog/inline/4809-img-2400-1.jpg` | Modern Backyard Remodeling Ideas for Los Angeles Homes, photo 2 of 2 |
| `/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/` | `gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg` | Modern Bedroom Remodeling in LA: Combining Function, Comfort, and Style, featured photo |
| `/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Modern Bedroom Remodeling in LA: Combining Function, Comfort, and Style, photo 1 of 2 |
| `/modern-bedroom-remodeling-in-la-combining-function-comfort-and-style/` | `blog/featured/5044-whatsapp-image-2024-07-27-at-12-50-00-pm-2.jpg` | Modern Bedroom Remodeling in LA: Combining Function, Comfort, and Style, photo 2 of 2 |
| `/modern-vs-traditional-remodeling-styles-in-los-angeles-homes/` | `blog/featured/5192-dsc0255.jpg` | Modern vs. Traditional Remodeling Styles in Los Angeles Homes, featured photo |
| `/modern-vs-traditional-remodeling-styles-in-los-angeles-homes/` | `blog/inline/4578-dsc0383.jpg` | Modern vs. Traditional Remodeling Styles in Los Angeles Homes, photo 1 of 1 |
| `/navigating-contractor-selection-after-a-fire-what-los-angeles-homeowners-should-know/` | `gallery/room-addition/2467-room-addition-gallery-7.jpg` | Navigating Contractor Selection After a Fire: What Los Angeles Homeowners Should Know, featured photo |
| `/navigating-contractor-selection-after-a-fire-what-los-angeles-homeowners-should-know/` | `gallery/room-addition/2465-room-addition-gallery-5.jpg` | Navigating Contractor Selection After a Fire: What Los Angeles Homeowners Should Know, photo 1 of 2 |
| `/open-concept-remodels-that-work-best-in-los-angeles-homes/` | `blog/featured/4839-living-room.jpg` | Open-Concept Remodels That Work Best In Los Angeles Homes, featured photo |
| `/open-concept-remodels-that-work-best-in-los-angeles-homes/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Open-Concept Remodels That Work Best In Los Angeles Homes, photo 1 of 1 |
| `/painting-kitchen-cabinets-pros-cons-how-to-know-if-its-the-right-choice-for-your-home/` | `gallery/general-remodeling/2504-room-addition-gallery-23.jpg` | Painting Kitchen Cabinets: Pros, Cons & How to Know If It’s the Right Choice for Your Home, featured photo |
| `/painting-kitchen-cabinets-pros-cons-how-to-know-if-its-the-right-choice-for-your-home/` | `gallery/kitchen-remodeling/2340-kitchen-gallery-11.jpg` | Painting Kitchen Cabinets: Pros, Cons & How to Know If It’s the Right Choice for Your Home, photo 1 of 2 |
| `/pinterest-inspired-home-design-trends-2026-fresh-ideas-for-kitchens-bathrooms-and-living-spaces/` | `gallery/general-remodeling/1824-5-general-remodeling.jpg` | Pinterest-Inspired Home Design Trends 2026: Fresh Ideas for Kitchens, Bathrooms, and Living Spaces, featured photo |
| `/pinterest-inspired-home-design-trends-2026-fresh-ideas-for-kitchens-bathrooms-and-living-spaces/` | `gallery/general-remodeling/2491-room-addition-gallery-10-1.jpg` | Pinterest-Inspired Home Design Trends 2026: Fresh Ideas for Kitchens, Bathrooms, and Living Spaces, photo 1 of 2 |
| `/popular-backyard-upgrades-for-la-homes/` | `blog/featured/4233-freestanding-solid-stucco-patio-cover-with-shingle-roof.jpg` | Backyard Makeovers That Increase Home Value and Lifestyle in Los Angeles, featured photo |
| `/popular-backyard-upgrades-for-la-homes/` | `blog/inline/4900-los-angeles-backyard-remodeling-level-up-contractor.jpg` | Backyard Makeovers That Increase Home Value and Lifestyle in Los Angeles, photo 1 of 2 |
| `/popular-backyard-upgrades-for-la-homes/` | `gallery/backyard-remodeling/4217-26.jpg` | Backyard Makeovers That Increase Home Value and Lifestyle in Los Angeles, photo 2 of 2 |
| `/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/` | `blog/featured/4810-img-2401-1-5-03-23-am.jpg` | Remodeling Hillside Homes In Los Angeles: Challenges And Smart Solutions, featured photo |
| `/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/` | `blog/inline/4811-img-2402-1-5-03-23-am.jpg` | Remodeling Hillside Homes In Los Angeles: Challenges And Smart Solutions, photo 1 of 2 |
| `/remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/` | `blog/inline/5626-20220220-121504.jpg` | Remodeling Hillside Homes In Los Angeles: Challenges And Smart Solutions, photo 2 of 2 |
| `/remodeling-technologies-in-los-angeles-homes-innovations-transforming-2026-projects/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | Remodeling Technologies in Los Angeles Homes: Innovations Transforming 2026 Projects, photo 1 of 2 |
| `/see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction/` | `gallery/adu/2547-adu-gallery-7.jpg` | See Your Remodel in 3D with Level Up Contractor: Visualize Your Dream Home Before Construction, featured photo |
| `/signs-its-time-to-remodel-your-home-in-los-angeles/` | `blog/featured/4776-20240919-163936-1.jpg` | Signs It’s Time to Remodel Your Home in Los Angeles, featured photo |
| `/small-bathroom-remodeling-in-los-angeles-how-to-get-big-results/` | `blog/featured/4569-dsc0397.jpg` | Small Bathroom Remodeling in Los Angeles: How to Get Big Results, featured photo |
| `/small-bathroom-remodeling-in-los-angeles-how-to-get-big-results/` | `gallery/bathroom-remodeling/4587-bathroom-1-1.jpg` | Small Bathroom Remodeling in Los Angeles: How to Get Big Results, photo 1 of 2 |
| `/small-bathroom-remodeling-in-los-angeles-how-to-get-big-results/` | `gallery/bathroom-remodeling/2361-bathroom-gallery-14.jpg` | Small Bathroom Remodeling in Los Angeles: How to Get Big Results, photo 2 of 2 |
| `/smart-room-additions-that-add-real-value-to-la-homes/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Smart Room Additions That Add Real Value to LA Homes, featured photo |
| `/smart-room-additions-that-add-real-value-to-la-homes/` | `gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg` | Smart Room Additions That Add Real Value to LA Homes, photo 1 of 2 |
| `/the-kitchen-workflow-how-los-angeles-homes-can-remodel-for-maximum-efficiency/` | `blog/featured/4631-screenshot-2023-08-04-at-3-28-59-pm-07-08-2023-13-20-25-391.jpg` | The Kitchen Workflow: How Los Angeles Homes Can Remodel for Maximum Efficiency, featured photo |
| `/the-kitchen-workflow-how-los-angeles-homes-can-remodel-for-maximum-efficiency/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | The Kitchen Workflow: How Los Angeles Homes Can Remodel for Maximum Efficiency, photo 1 of 2 |
| `/the-kitchen-workflow-how-los-angeles-homes-can-remodel-for-maximum-efficiency/` | `blog/featured/4776-20240919-163936-1.jpg` | The Kitchen Workflow: How Los Angeles Homes Can Remodel for Maximum Efficiency, photo 2 of 2 |
| `/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/` | `blog/featured/4776-20240919-163936-1.jpg` | The Step-by-Step Home Remodeling Checklist for Los Angeles Residents, featured photo |
| `/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/` | `blog/inline/4881-los-angeles-home-remodeling-level-up-contractor.jpg` | The Step-by-Step Home Remodeling Checklist for Los Angeles Residents, photo 1 of 2 |
| `/the-step-by-step-home-remodeling-checklist-for-los-angeles-residents/` | `blog/inline/4883-los-angeles-home-remodeling-level-up-contractor-1.jpg` | The Step-by-Step Home Remodeling Checklist for Los Angeles Residents, photo 2 of 2 |
| `/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/` | `blog/featured/4924-los-angeles-adu-level-up-contractor.jpg` | The Ultimate Guide to Building an ADU in Los Angeles Without the Stress, featured photo |
| `/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/` | `gallery/adu/4785-levelup-58.jpg` | The Ultimate Guide to Building an ADU in Los Angeles Without the Stress, photo 1 of 2 |
| `/the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress/` | `gallery/adu/2548-adu-gallery-8.jpg` | The Ultimate Guide to Building an ADU in Los Angeles Without the Stress, photo 2 of 2 |
| `/top-home-builders-in-los-angeles-why-la-construction-sets-the-standard/` | `blog/featured/5190-493890856-1245197310944166-8740813328343096649-n.jpg` | Home Builders in Los Angeles: Why LA Construction Sets the Standard, featured photo |
| `/top-home-builders-in-los-angeles-why-la-construction-sets-the-standard/` | `blog/featured/4569-dsc0397.jpg` | Home Builders in Los Angeles: Why LA Construction Sets the Standard, photo 1 of 2 |
| `/top-home-builders-in-los-angeles-why-la-construction-sets-the-standard/` | `gallery/backyard-remodeling/4217-26.jpg` | Home Builders in Los Angeles: Why LA Construction Sets the Standard, photo 2 of 2 |
| `/top-kitchen-design-ideas-for-2026-smart-stylish-and-functional-spaces/` | `gallery/kitchen-remodeling/5430-dsc0031.jpg` | Top Kitchen Design Ideas for 2026: Smart, Stylish, and Functional Spaces, photo 1 of 1 |
| `/transforming-bedrooms-in-los-angeles-remodel-ideas-for-comfort-and-function/` | `blog/featured/5044-whatsapp-image-2024-07-27-at-12-50-00-pm-2.jpg` | Transforming Bedrooms in Los Angeles: Remodel Ideas for Comfort and Function, featured photo |
| `/transforming-bedrooms-in-los-angeles-remodel-ideas-for-comfort-and-function/` | `gallery/room-addition/2497-room-addition-gallery-16.jpg` | Transforming Bedrooms in Los Angeles: Remodel Ideas for Comfort and Function, photo 1 of 1 |
| `/upgrading-your-bathroom-without-overhaul-strategic-remodel-tips-for-los-angeles/` | `gallery/bathroom-remodeling/4860-los-angeles-home-remodeling-level-up-bathroom.jpg` | Upgrading Your Bathroom Without Overhaul: Strategic Remodel Tips for Los Angeles, featured photo |
| `/what-to-know-before-building-an-adu-in-los-angeles/` | `gallery/adu/4785-levelup-58.jpg` | What to Know Before Building an ADU in Los Angeles, featured photo |
| `/what-to-know-before-building-an-adu-in-los-angeles/` | `gallery/adu/2554-adu-gallery-15.jpg` | What to Know Before Building an ADU in Los Angeles, photo 1 of 2 |
| `/what-to-know-before-building-an-adu-in-los-angeles/` | `gallery/adu/2551-adu-gallery-11.jpg` | What to Know Before Building an ADU in Los Angeles, photo 2 of 2 |
| `/what-to-know-before-remodeling-a-bathroom-in-los-angeles/` | `gallery/bathroom-remodeling/2349-bathroom-gallery-2.jpg` | What to Know Before Remodeling a Bathroom in Los Angeles, featured photo |
| `/what-to-know-before-remodeling-a-bathroom-in-los-angeles/` | `gallery/bathroom-remodeling/2349-bathroom-gallery-2.jpg` | What to Know Before Remodeling a Bathroom in Los Angeles, photo 1 of 2 |
| `/what-to-know-before-remodeling-a-bathroom-in-los-angeles/` | `gallery/bathroom-remodeling/2350-bathroom-gallery-3.jpg` | What to Know Before Remodeling a Bathroom in Los Angeles, photo 2 of 2 |
| `/whole-home-remodel-mistakes-los-angeles-homeowners-should-avoid/` | `blog/featured/4861-los-angeles-home-remodeling-level-up-contractor.jpg` | Whole-Home Remodel Mistakes Los Angeles Homeowners Should Avoid, featured photo |
| `/whole-home-remodel-mistakes-los-angeles-homeowners-should-avoid/` | `blog/inline/5067-screenshot-2023-07-28-at-9-07-59-pm.jpg` | Whole-Home Remodel Mistakes Los Angeles Homeowners Should Avoid, photo 1 of 1 |
| `/why-general-remodeling-is-a-smart-move-for-la-homeowners/` | `blog/featured/4839-living-room.jpg` | Why General Remodeling Is a Smart Move for LA Homeowners, featured photo |
| `/why-general-remodeling-is-a-smart-move-for-la-homeowners/` | `blog/inline/4841-20240903-150103-1.jpg` | Why General Remodeling Is a Smart Move for LA Homeowners, photo 2 of 2 |

</details>

