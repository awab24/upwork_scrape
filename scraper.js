const {connect } = require ("puppeteer-real-browser");
const fs = require("fs");

class WorkingUpworkScraper_NoCookie {
    constructor() {
        this.browser = null;
        this.page = null;
    }

    async init(cookieData = null) {
        console.log("Intializing browser....");
        try{
            const {browser, page} = await connect({
                headless: true, 
                args: [
                    "--no-sandbox", 
                    "--disable-setuid-sandbox", 
                    "--disable-dev-shm-usage", 
                    "--disable-gpu",
                ],
                fingerprint: true,
                turnstile: true,
                connectOption: {
                    defaultViewport: null,
                },
            });
            this.browser = browser;
            this.page = page;
            if (cookieData && Array.isArray(cookieData) && cookieData.length > 0){
                console.log("Attemping to load provided cookies....");
                try{
                    await this.page.setCookie(...cookieData);
                    console.log("Cookies loaded successfully");

                }
                catch (error){
                    console.error("Failed to load or set cookies: ", error.message);

                }
            }
            await this.page.setUserAgent(
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) chrome/"
);


            console.log("Browser intialized");
            return true;
        } catch(error){
            console.error("Failed to intialize browser", error.message);
            return false;
        }
    }

    //Navigate to upwork function
    async navigateToUpwork(targetUrl) {
        console.log(`Navigating to ${targetUrl}......`);
        try {
            await this.page.goto(targetUrl, {
                waitUntil: "networkidle0",
                timeout: 60000,
            });
            await this.waitForCloudflareComplete();
            await this.delay(3000, 5000);
            console.log("Successfully reached the target page");
            return true;
        } catch (error) {
            console.error("Navigation failed", error.message);
            return false;
        }
    }


    //Delay function
    async delay(min =2000, max =4000){
        const delay = Math.random() * (max-min) + min;
        console.log(`Waiting ${Math.round(delay / 1000)}s...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
    }

    async waitForCloudflareComplete () {
        console.log("Waiting for Cloudfare to complete...");
        let attemps = 0;
        const maxAttemps = 20;
        while (attemps < maxAttemps) {
            attemps++;
            const title = await this.page.title();
            const url = this.page.url();
            console.log(`Attempt ${attemps}/${maxAttemps} - ${title}`);
            if(
                url.includes("upwork.com") &&
                !title.toLowerCase().includes("cloudflare") && 
                !title.toLowerCase().includes("checking")
            ) {
                console.log("cloudflare completely bypassed!");
                return true;
            }
            await this.delay(5000, 8000);

        }
        console.log("Continuing despite potential cloudflare...");
        return true;
    }

    //Find job elements function
    async findJobElements() {
        console.log("Looking for job elements...");
        const selectors = [
            'article[data-test="JobTitle"]',
            ".Job-title",
            ".air3-card.job-title",
        ];
        for (const selector of selectors){
            try{
                await this.page.waitForSelector(selector, {timeout: 1000});
                const elements = await this.page.$$(selector);
                if (elements.length > 0) {
                    console.log(`Found ${elements.length} elements with: ${selector}`);
                    return { elements, selector};
                }
            } catch(error){
                console.log(` Selector failed: ${selector}`);
            }
        }
        console.log("No job elements found.");
        await this.page.screenshot({path: "debug_no_jobs.png", fullPage: true});
        return {elements: [], selector: "none"};

    }

    //scraping jobs function
    async scrapeJobs(maxJobs = 20){
        console.log("Starting job scraping....");
        const jobs = [];
        try {
            const {elements: jobElements} = await this.findJobElements();
            if (jobElements.length === 0){
                console.log("No job elements found to scrape");
                return jobs;
            }

            const maxJobsToProcess = Math.min(jobElements.length, maxJobs);
            for (let i = 0; i < maxJobsToProcess; i++){
                try {
                    const jobData await jobElements[i].evaluate((element) => {
                        const getText = (selector) => 
                            element.querySelector(selector)?.textContent.trim() || null;

                        //New: Get job ID from artucke attribute
                        const job_id = element.getAttribute ("data-ev-job-uid") || null;

                        //Title and url
                        const titleLink = element.querySelector(
                            'h2 a[href*="/jobs/"], [data-test]="job-title-title-link"]'
                        );

                        const title = titleLink?.textContent.trim() || "No title";
                        const url = titleLink?.href || "No URL";

                        //Full Description 
                        const description  = 
                        getText (
                            '[data-test="UpCLineClamp JobDescription"] p, .air3-Line-clamp p'
                        ) || "No descrption";

                        //Budget, Experience, and posted time
                        let budget = "Not specified";
                        let experienceLevel = "Not specfied";
                        const jobInfoItems = element.querySelectorAll(
                            '[data-test="JobInfo"] li, .job-title-info-list li'
                        );
                        jobInfoItems.forEach((item) => {
                            const text = item.textXContent.trim();
                            if(text.includes("Hourly") || text.includes("Fixed-price"))
                                budget = text;
                            if (
                                text.includes("Entry") ||
                                text.includes ("Intermediate") ||
                                text.includes("Expert")
                            )
                                experienceLevel = text;
                        });

                        const posted = 
                        getText (
                            '[data-test="job-published-date"] small, small.text-light'
                        )
                            ?.replace("Posted", "")
                            .trim() || "unknown";

                            //skills
                            const skills = Array.from (
                                element skills Array.from (
                                    element.querySelectorAll(
                                        '[data-test="token"] span, .air3-token span'
                                    )
                                ).map((el) => el.textContent.trim());

                                //Client Info
                                const paymentVerified = getText (
                                    '[data-test="payment-verification-badge"]'
                                )?.includes("Payment verified")
                                ? "Verified"
                                : "Unverified";
                                
                                const rating = getText(".air3-rating-value-text")
                                ? `${getText(".air3-rating-value-text")} stars`
                                : "No rating";

                                const totalSpent = getText('[data-test = "total-spent] strong')
                                ? `${getText('[data-test="total-spent"] strong')} spent`
                                : "No spend";
                                const location = getText('[data-test="location"]') || "No location";
                                const clientInfo = `${paymentVerified} | ${rating} | ${totalSpent} | ${location}`;

                                //Return the complete object
                                return{
                                    job_id,
                                    title,
                                    description,
                                    budget, 
                                    experienceLevel, 
                                    posted,
                                    skills,
                                    clientInfo,
                                    url,
                                };
                            
                    });


                    if (jobData && jobData.title !== "No title" ) {
                        jobs.push({
                            id: jobs.length +1,
                            ...jobData,
                            scrapedAt: new Date().toISOString(),
                        });
                        console.log(
                            `Job ${jobs.length}: [${
                                jobData.job_id
                            }] ${jobData.title.substring(0, 40)}...`
                        );
                    }
                    else{
                        console.log(`Skipped job ${i+1} - no valid data found`);
                    }
                    wait this.delay(200, 500);
                } catch (error) {
                    console.log(`Error processing job ${i+1}:`, error.message);

                }
            }
        } catch (error) {
            console.error("Scraping error:", error.message);
        }
        return jobs;
    }

    async close() {
        try {
            if (this.browser) {
                await this.browser.close();
                console.log("Browser closed");
            }
        } catch (error) {
            console.log("Error closing browser", error.message);
        }
    }
}

module.exports = WorkingUpworkScraper_NoCookie;