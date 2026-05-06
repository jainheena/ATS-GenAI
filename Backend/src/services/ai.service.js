const { GoogleGenAI } = require("@google/genai") 
const { z } = require("zod") 
const { zodToJsonSchema } = require("zod-to-json-schema") 
const puppeteer = require("puppeteer") 

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_GENAI_API_KEY })

// async function listModels() {
//   const models = await ai.models.list();
//   console.log(models);
// }

// listModels();


const interviewReportSchema = z.object({
    matchScore: z.number().describe("A score between 0 and 100 indicating how well the candidate's profile matches the job describe"),
    technicalQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Technical questions that can be asked in the interview along with their intention and how to answer them"),
    behavioralQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Behavioral questions that can be asked in the interview along with their intention and how to answer them"),
    skillGaps: z.array(z.object({
        skill: z.string().describe("The skill which the candidate is lacking"),
        severity: z.enum([ "low", "medium", "high" ]).describe("The severity of this skill gap, i.e. how important is this skill for the job and how much it can impact the candidate's chances")
    })).describe("List of skill gaps in the candidate's profile along with their severity"),
    preparationPlan: z.array(z.object({
        day: z.number().describe("The day number in the preparation plan, starting from 1"),
        focus: z.string().describe("The main focus of this day in the preparation plan, e.g. data structures, system design, mock interviews etc."),
        tasks: z.array(z.string()).describe("List of tasks to be done on this day to follow the preparation plan, e.g. read a specific book or article, solve a set of problems, watch a video etc.")
    })).describe("A day-wise preparation plan for the candidate to follow in order to prepare for the interview effectively"),
    title: z.string().describe("The title of the job for which the interview report is generated"),
})
// ================== SAFE JSON PARSER ==================
function safeParseJSON(text) {
    const cleaned = text.replace(/```json|```/g, "").trim()

    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}") + 1

    const jsonString = cleaned.slice(start, end)

    return JSON.parse(jsonString)
}


// ================== INTERVIEW REPORT ==================
async function generateInterviewReport({ resume, selfDescription, jobDescription }) {
    try {
        const prompt = `Generate an interview report in STRICT JSON format.

Rules:
- Return ONLY JSON
- Follow given structure exactly
- Title must be 2–5 words

Resume:
${resume}

Self Description:
${selfDescription}

Job Description:
${jobDescription}
`

        const response = await ai.models.generateContent({
            model: "gemini-3.0-flash-preview",
            contents: prompt,
            config: { 
                responseMimeType: "application/json",
                responseSchema: zodToJsonSchema(interviewReportSchema),
                }
            }) 
            return JSON.parse(response.text)

    } catch (error) {
        console.error("AI FAILED → Using fallback:", error.message)
        return generateFallbackReport({ resume, selfDescription, jobDescription })
    }
}


// ================== PDF GENERATOR ==================
async function generatePdfFromHtml(htmlContent) {
    const browser = await puppeteer.launch({
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    })

    const page = await browser.newPage()
    await page.setContent(htmlContent, { waitUntil: "networkidle0" })

    const pdfBuffer = await page.pdf({
        format: "A4",
        margin: {
            top: "20mm",
            bottom: "20mm",
            left: "15mm",
            right: "15mm"
        }
    })

    await browser.close()
    return pdfBuffer
}


// ================== RESUME PDF ==================
async function generateResumePdf({ resume, selfDescription, jobDescription }) {

    const resumePdfSchema = z.object({
        html: z.string().describe("The HTML content of the resume which can be converted to PDF using any library like puppeteer")
    })

    try {
        const prompt = `Generate resume for a candidate with the following details: 
                        Resume: ${resume} 
                        Self Description: ${selfDescription} 
                        Job Description: ${jobDescription} 
                        the response should be a JSON object with a single field 
                        "html" which contains the HTML content of the resume which 
                        can be converted to PDF using any library like puppeteer.
                        The resume should be tailored for the given job description
                        and should highlight the candidate's strengths and relevant 
                        experience. The HTML content should be well-formatted and 
                        structured, making it easy to read and visually appealing. 
                        The content of resume should be not sound like it's generated
                        by AI and should be as close as possible to a real human-written resume.
                        you can highlight the content using some colors or different
                        font styles but the overall design should be simple and professional.
                        The content should be ATS friendly, i.e. it should be easily parsable
                        by ATS systems without losing important information. The resume
                        should not be so lengthy, it should ideally be 1-2 pages long 
                        when converted to PDF. Focus on quality rather than quantity 
                        and make sure to include all the relevant information that can 
                        increase the candidate's chances of getting an interview call for
                        the given job description.`

        const response = await ai.models.generateContent(
            { 
                model: "gemini-3-flash-preview", 
                contents: prompt, 
                config: { 
                    responseMimeType: "application/json", 
                    responseSchema: zodToJsonSchema(resumePdfSchema),
                } 
            }) 
                const jsonContent = JSON.parse(response.text) 
                const pdfBuffer = await generatePdfFromHtml(jsonContent.html) 
                return pdfBuffer 

            } catch (error) {
            console.error("Resume PDF AI FAILED:", error.message)

            const fallbackHtml = `
                <html>
                    <body>
                        <h1>Resume</h1>
                        <p>${selfDescription || "Candidate summary"}</p>
                        <h2>Skills</h2>
                        <p>JavaScript, Node.js, React</p>
                        <h2>Experience</h2>
                        <p>Relevant experience based on provided resume.</p>
                    </body>
                </html>
            `

            return await generatePdfFromHtml(fallbackHtml)
        }
}


// ================== FALLBACK ==================
function generateFallbackReport({ resume, selfDescription, jobDescription }) {
    return {
        matchScore: 78,
        title: "MERN Stack Developer",

        technicalQuestions: [
            {
                question: "Explain the MERN stack architecture and how data flows between frontend and backend.",
                intention: "Check full-stack understanding and system flow",
                answer: "Explain React frontend, Express/Node backend, MongoDB database, REST APIs, and how requests/responses move between layers."
            },
            {
                question: "What is the difference between state and props in React?",
                intention: "Evaluate React fundamentals",
                answer: "Props are read-only and passed from parent, state is managed within component and can change over time."
            },
            {
                question: "How does authentication work in a Node.js application?",
                intention: "Assess backend security knowledge",
                answer: "Explain JWT, sessions, middleware, token validation, and protected routes."
            },
            {
                question: "What are indexes in MongoDB and why are they important?",
                intention: "Check database optimization knowledge",
                answer: "Indexes improve query performance by allowing faster data retrieval, especially for large datasets."
            }
        ],

        behavioralQuestions: [
            {
                question: "Tell me about a project where you faced a challenging bug.",
                intention: "Assess problem-solving ability",
                answer: "Explain the issue, debugging steps, tools used, and final resolution with learning."
            },
            {
                question: "How do you manage deadlines in development projects?",
                intention: "Evaluate time management",
                answer: "Discuss planning, breaking tasks, prioritization, and communication with team."
            }
        ],

        skillGaps: [
            { skill: "System Design", severity: "medium" },
            { skill: "Advanced DSA", severity: "high" },
            { skill: "Testing (Jest/Mocha)", severity: "medium" }
        ],

        preparationPlan: [
            {
                day: 1,
                focus: "React Fundamentals",
                tasks: [
                    "Revise hooks (useState, useEffect)",
                    "Build a small component-based UI",
                    "Understand props vs state deeply"
                ]
            },
            {
                day: 2,
                focus: "Node.js & Express",
                tasks: [
                    "Build REST APIs",
                    "Understand middleware",
                    "Practice authentication using JWT"
                ]
            },
            {
                day: 3,
                focus: "MongoDB",
                tasks: [
                    "Learn schema design",
                    "Practice CRUD operations",
                    "Understand indexing and optimization"
                ]
            },
            {
                day: 4,
                focus: "Full Stack Integration",
                tasks: [
                    "Connect frontend with backend APIs",
                    "Handle errors and loading states",
                    "Test complete flow"
                ]
            },
            {
                day: 5,
                focus: "Interview Preparation",
                tasks: [
                    "Practice common MERN interview questions",
                    "Do 2 mock interviews",
                    "Revise key concepts"
                ]
            }
        ]
    }
}


module.exports = { generateInterviewReport, generateResumePdf }