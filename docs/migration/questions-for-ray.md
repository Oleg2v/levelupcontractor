# Open questions for Ray

Collected from the five extraction steps (content pages, blog, SEO and URLs, media, technical audit) and from the content migration itself, merged into one list and sorted by importance. Each question says what we did in the meantime, so the build is not blocked. The edits themselves are listed in [content-edits.md](content-edits.md); photos are explained in [media.md](media.md).

## Decide first

1. **A review of another company is live on all 18 area pages (`/home-remodeling-<city>-ca/`).** The review by "Eli Revivo" praises "Energy Star Remodeling" and "Udi". Please remove it from the live site now. Are the other three reviews there (Daniel K, Melina Camin, Arleen Taylor) real Google reviews we may reuse?
   *Meanwhile:* the area pages are not migrated yet; that review will never be migrated. We also removed the sentence naming "Pool & Patio Designs" on the Backyard page, and unlinked two links to patio-cover companies (Rollac, Built2order) in the patio-cover article; the link words stay.

2. **Prices are gone everywhere, as you asked. How should cost questions be answered?** Every price, cost range, rent figure and dollar figure was removed from the pages, the posts and the search descriptions, and the four cost-calculator buttons were removed. Cost FAQ items whose answer was only a price were removed (9, all in posts); cost answers with other content keep that content (for example the Kitchen FAQ now reads "Prices vary based on scope and materials. Detailed line-item quotes are provided."). Do you want to supply one answer to reuse, such as "We give an itemized estimate after a free consultation"?
   *Meanwhile:* the cost tables on the ADU, Garage Conversion and Room Addition pages keep their other columns (size, timeline, inclusions); no new words were written.

3. **One article is not published: "How Much Does Home Remodeling Cost in Los Angeles?"** (`/how-much-does-home-remodeling-cost-in-los-angeles/`). Its only cost content was the price list, so without prices it is general advice under a cost title. Revise it, keep it as is without prices, or retire it with a redirect? Its URL ranks, so it needs either a page or a 301.
   *Meanwhile:* `draft: true` (not built). The other cost article, "How Much Does It Cost to Convert a Garage Into an ADU in Los Angeles?", keeps enough content about what drives the cost and stays published.

4. **Ranking claims were removed. Please confirm.** Deleted: "No.1", "#1", "Best ADU Builders", "Premier", "Top-rated", "a trusted leader", "As a leading ADU contractor", "one of the finest", "the name to trust", "the perfect option", "the best contractor in LA" (6 posts), "one of the top licensed contractors", "top-notch", "top-quality", "the best materials", "the highest quality", "the highest standards". The ADU H1 is now "ADU Contractor Los Angeles | ADU Builders & Construction", the Kitchen H1 "Kitchen Remodeling in Los Angeles", the General page search title "General Contractor Los Angeles | Free Quote Today", and the article title "Top Home Builders in Los Angeles…" became "Home Builders in Los Angeles: Why LA Construction Sets the Standard" (the article presented Level Up as one of them).
   *Meanwhile:* titles that give general advice keep their wording: "Hire the Best Los Angeles Contractor for Your Home Remodeling Project", "How to Choose the Most Reliable ADU Contractor in Los Angeles", "The Best Kitchen Flooring Options…", "Best Patio Remodeling Ideas…". Tell us if you want those changed too.

5. **13 photos were replaced and need your OK.** The garage-conversion hero was a Freepik stock photo; seven blog featured images were AI-generated or AI-looking graphics (two named "Gemini_Generated_Image", one with "$1,500–$2,500" printed on it); two were 3D renders signed "Amit Ovadia Design"; the Blog header and the Bathroom Gallery header and card were stock-looking. Each replacement is one of your own project photos of the same topic, preferably one the site already uses for it (the table is in [media.md](media.md)). Which garage-conversion photos should the Garage Conversion page use? Are the "Amit Ovadia Design" renders yours to use at all?
   *Meanwhile:* replacements are in place and marked `"replacement": true`.

6. **The 42 blog photos that the scrape missed are back, except one. Two questions about the patio-cover article.** A one-time download of exactly those 42 files from the WordPress media library was allowed and done on December 1, 2026; 51 of their 52 uses are back in their posts. Left out: the photo 60c877945a404bc1954863194e76beb6.webp in "Choosing the Right Patio Cover…" is an edited copy of your gallery photo backyard-gallery-25: the three workers in it are removed and the gap filled in, and the file is enlarged four times with no camera data (an AI edit), so it is treated like the other AI images. Do you want the unedited photo there instead? And may we use Custom-wood-patio-with-lattice-roof.jpg in the same article? Its file names "German Prokopev" as artist and copyright holder. (Details in [media.md](media.md).)
   *Meanwhile:* the edited copy is left out (the text is unchanged) and the Prokopev photo is used.

7. **The Kitchen FAQ answer about permits reads backwards.** "Can I do a kitchen remodel in LA without a permit?" is answered "Yes, for electrical, plumbing, or structural work." That suggests no permit is needed for that work. Delete the item, or confirm the wording?
   *Meanwhile:* kept word for word (it breaks no rule), but it should not go live as is.

8. **Years in business.** We deleted the sentences that contradict "in business since 2011": "since 2015" (Garage), "decades of experience" (Backyard), "25+ years of combined experience" (ADU/West Hills post), and the "general engineering contractor" line (your license is class B, General Building). "Over a decade", "over ten years", "10+ years" and "more than 10 years" stay. Is there one line you want everywhere, for example "in construction since 2011"? May we state a number of completed projects ("more than 200" and the hidden "2,531" do not match)?
   *Meanwhile:* as above.

9. **Services and promises we cannot confirm.** Still on the pages: commercial work and tenant improvements, roofing, urgent repairs (General); pools and jacuzzis (About, Backyard); solar panels (About); financing, lending partners and grants (Garage); in-house architects (Room Addition, Kitchen); a warranty (Room Addition); charity pledges to Feeding America and St. Jude (About); "surpass California's Title 24 standards", "saves 20% of project time" (ADU); speed and budget guarantees (Backyard, Kitchen). Which are true today?
   *Meanwhile:* kept word for word; only rule-breaking text was removed.

10. **Your personal number.** The About page linked your name to 561-962-2319. Should that number ever be public?
    *Meanwhile:* the link is removed; only (855) 665-0708 is used.

11. **Byline.** Every post shows "Ray Kalini", while WordPress lists the authors as "Admin" (73 posts) and "muhit" (15 posts, everything since May 2026). Keep "Ray Kalini", show the writer, or show "Level Up Contractor"? This also sets the author in search results.
    *Meanwhile:* `byline: "Ray Kalini"`, as shown today.

## Content

12. **Garbled sentences are kept word for word. May we delete them?** We only made the deletions the rules require, so these remain, for example: "we just deliver hunts with results that you expect 10 out of 10 times" (ADU); "Cost of Room Additions Varying Withhold off Type and Additions Used Materials…" (Room Addition FAQ); "supply winners that leave you taking a look at why did not we do this sooner?" (Bathroom); "LADBS does sweep with permits to keep things sane and legit" (Garage FAQ); "Indeed, brilliant across the board for any budget." (Kitchen FAQ); "We design drought-tolerant." (Backyard); "Check the local experience among the General Contractors Los Angeles CA in comparison…" (General); headings pasted into paragraphs ("Garage Conversion Cost Los Angeles: What You Need To Know How much…"); a sentence set as a heading on the General page; "Benefits of a Room Addition:" listed as an FAQ question.
    *Meanwhile:* kept; deleting them is allowed, rewriting is not.

13. **Kitchen FAQ: desktop and mobile were different.** The desktop set (5 questions) is kept, as instructed. The mobile set (7 questions, including "Do you warranty your work?" and a 4-to-8-week timeline against the desktop's 6 to 12 weeks) is not used.
    *Meanwhile:* desktop version.

14. **Two legal facts were removed because they contain dollar figures.** "California law caps contractor deposits at ten percent of the total project cost or one thousand dollars, whichever is smaller" (kitchen-contractor article, with its two follow-up sentences) and "any project over $500 requires a license from the CSLB" (questions-to-ask article; also outdated, the threshold is $1,000 since January 1, 2025). They are not prices of your work. Allow them back as exceptions?
    *Meanwhile:* removed.

15. **Outdated or dated statements in posts.** "No owner-occupancy requirement (until 2025)" (multi-family ADU article; AB 976 changed the rules); 7 posts written as if 2025 were the present, three with 2025 in the URL; 6 titles stamped 2026 that will date in January. Update, keep or retire with redirects?
    *Meanwhile:* kept as written.

16. **Statistics without a source.** "can add 20 to 40 percent to appraised value", "returns 50 to 80 percent of its construction cost", "recoups 65–75% of its cost", "can raise your property's resale value by 20–30%", "most property owners recoup construction costs within 7–10 years", ADU "10–20% increase in property value", garage "adding 20-30% to the value of your home". Keep them?
    *Meanwhile:* kept (they are not prices).

17. **Copied or duplicate text.** A fire-damage paragraph from the January 2025 fire article also closes the ADU/West Hills article; the Kitchen page has two near-identical paragraphs ("A modern kitchen remodel in Los Angeles will help you keep up with the trends…" and "Stay ahead of the trends with a modern kitchen remodel…"); the "signs it's time" article uses one heading twice; the kitchen-timeline article seems to start mid-thought ("Not because contractors are slow…"). Delete the duplicates?
    *Meanwhile:* kept.

18. **Service areas differ from page to page.** The Areas menu has 18 cities; the pages also name Silver Lake, Echo Park, Culver City, Playa Vista, Highland Park, Venice Beach, West Hollywood, Santa Monica, Beverly Hills, Hollywood, Downtown LA and Long Beach, and West Hills (your office) has no area page. Which areas do you serve?
    *Meanwhile:* kept as written on each page.

19. **Legal pages need a legal review.** The Privacy Policy is template text (sweepstakes, credit cards, "Effective as of April 21, 2020") and its cookie list names Google Analytics, Google Ads, Tag Manager and the Meta Pixel, which must match what the new site really uses. Only the SMS part of the Terms is visible; the full website terms are hidden and say the site "is an E-Commerce Site". Should the full terms come back after review?
    *Meanwhile:* both pages are migrated as visible today (two typos fixed); the hidden terms are not used.

20. **Which button label everywhere?** "Book A Free Consultation" (most pages), "Get a Free Quote" (Garage, Backyard), "Request Free Estimate" (area pages), "Get Estimate" (home form).
    *Meanwhile:* each page keeps its own label; popup buttons point at `#consultation` (the consultation form).

21. **Address format.** Contact shows "6700 Fallbrook Avenue #224b, West Hills, CA" (no ZIP), Privacy "6700 Fallbrook Avenue #224b West Hills, CA 91307 United States"; the company facts say "6700 Fallbrook Ave #224B, West Hills, CA 91307". Which one?
    *Meanwhile:* each page keeps its text; templates should use the company facts.

22. **Backyard services list.** A cleaner list is hidden on the Backyard page (Pavers & Concrete, Artificial Turf, Patios & Decking, Retaining & Block Walls, Pools & Jacuzzis, Outdoor Kitchens, Low Voltage Lighting, Fencing & Gates). Is it your real list, and should it be shown?
    *Meanwhile:* not used (hidden on every device).

23. **Narrow fixes made under rule 5. OK?** Typos ("Noo pressure", "residuebut", "kicko,ff", "cle, an", "remodels,s", "Consrtuction", "Contructor", "awise", "Others Services", "it's usability", "you remodel", a stray ")"), British spellings ("Speciality", "neighbours", "neighbourhood", "maximise"), missing spaces, "Frequently Asked Question" → "Questions" on the service pages, and the second H1 on the Garage page shown as an H2. "timescales" was left as written (a word choice, not a spelling).
    *Meanwhile:* fixed, each one logged.

## Photos

24. **Gallery categories are mixed up.** On `/gallery/`, 32 photos are tagged both Room Addition and General Remodeling; `/general-remodeling-gallery/` holds room-addition construction photos; the Garage Conversion page's "Explore The Gallery" shows six backyard photos and links to the backyard gallery. Which photos belong where, and is there a garage-conversion set?
    *Meanwhile:* categories and links as on the live site (re-uploads of the same photo appear once, with both categories).

25. **About page review photos.** The photos next to Gena F. and Erna R. were stock-looking and are removed (those reviews show without a photo). Susan R.'s and Aleksei D.'s reviews (both bathrooms) sit next to ADU photos. Do you have photos of these customers' projects?
    *Meanwhile:* as described.

26. **Team and partners on About.** The hidden team section (Ray Kalini, Jenny Koral, Oleg k., Daniel Slovak, Alex Mykulevych, 250x300 headshots, with filler intro text) and the hidden "Meet Our Partners" strip (Angi, BuildZoom, HomeAdvisor, Houzz, Porch, Yelp logos) are not migrated. Are the people current, and do you want them shown with larger photos? Do you have active profiles on those review sites that should be linked?
    *Meanwhile:* not used (hidden on every device).

27. **Small photos.** 34 photos in use are under 1600 px on the long side (some under 420 px), including several headers (About 1274 px, ADU and Room Addition 800 px, Contact 948 px). Do you have full-resolution originals, especially of the crew-and-van photo and the 1280x720 backyard video frames?
    *Meanwhile:* used as on the live site; listed in [media.md](media.md).

28. **Alt text.** 391 photo uses had no usable alt text and received a neutral one from the page topic and position, marked "generated" (for example "Kitchen remodeling project, photo 4 of 13"). The WordPress alts are kept, even keyword phrases that do not describe the photo (a backyard photo labeled "garage conversion contractor los angeles"). Should someone write descriptive alts?
    *Meanwhile:* as described.

## Pages, addresses and search

29. **The 18 area pages.** They are indexable, linked from every page's menu and missing from the sitemaps. Rebuild them at the same addresses (recommended, to keep their rankings) or drop them with redirects?
    *Meanwhile:* not part of this step.

30. **`/gallery/` and `/pictures/` are the same page.** Keep `/gallery/` and redirect `/pictures/` there (301), pointing the "Pictures" menu item at `/gallery/`?
    *Meanwhile:* only `/gallery/` is prepared (its photo grid was phone-only on the live site; the data now holds all its photos and filters).

31. **The four cost-calculator pages will not exist.** Redirect each to its service page (ADU, Room Addition, Kitchen, Bathroom) or to Contact?
    *Meanwhile:* not built; their buttons are removed.

32. **Video page.** Build `/video/` from your YouTube videos (35 distinct; one URL is pasted twice) or redirect it to the gallery?
    *Meanwhile:* not part of this step.

33. **`/thankyou/`.** Does a form send people there after submitting, or does Google Ads count a conversion on it?
    *Meanwhile:* not part of this step.

34. **Blog clean-up.** Overlapping articles (2 on ADU vs garage conversion, 2 on signs to remodel, 6 on choosing a contractor, 5 on kitchen trends): keep and cross-link, or merge with redirects? Delete the duplicate empty "Bathroom Remodeling" category and the empty DIY Projects and Project Spotlights? Fix "Adu / Room Addition / Garage conversion" capitalization and move the 8 posts filed only under Full Home Remodeling?
    *Meanwhile:* categories exactly as in WordPress.

35. **Search Console and redirects.** Which sitemap is submitted (probably `/sitemap_index.xml`)? Can we get Search Console access or an export of the Rank Math redirections, to check old addresses before the switch?
    *Meanwhile:* not part of this step.

36. **Tracking.** The site loads two Google Tag Manager containers (GTM-MP8D9PS3 and GTM-P9GCPX8F). Are both needed?
    *Meanwhile:* not part of this step.

37. **Google link.** What is your Google Business Profile link? The footer "Google" button opens a Google search page (the Contact page has the same search link).
    *Meanwhile:* the Contact page keeps the link as it is.

38. **Dead Title 24 link.** The energy.ca.gov Title 24 page linked from 38 posts returns 404, and three other links are malformed. Link the words to energy.ca.gov's live Building Energy Efficiency Standards page instead?
    *Meanwhile:* the links are removed; the words stay.

39. **Comments.** Comments are open on one post only (the January 2025 fire article). Keep comments off everywhere?
    *Meanwhile:* no comments in the data.

40. **Blog search.** The live blog sidebar sends searches to WordPress. Should the new blog have its own search?
    *Meanwhile:* the search box is kept in the page outline without a target.
