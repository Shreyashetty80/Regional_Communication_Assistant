import os
from dotenv import load_dotenv
from google import genai


# ============================================================
# LOAD ENVIRONMENT
# ============================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")


# ============================================================
# GEMINI CLIENT
# ============================================================

client = None

if GEMINI_API_KEY:
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        print("Gemini client initialized.")
    except Exception as e:
        print("Gemini client initialization failed:")
        print(type(e).__name__, e)
else:
    print("GEMINI_API_KEY not found in .env")


# ============================================================
# PROJECT KNOWLEDGE
# ============================================================

PROJECT_KNOWLEDGE = """
PROJECT INFORMATION

Project Name:
Context-Aware Smart Communication Assistant for Regional Languages

College:
Canara Engineering College, Mangaluru, India

Department:
Information Science and Engineering

Project Type:
AI / NLP / Conversational AI / Voice-Enabled Assistant

Supported Languages:
1. English
2. Kannada
3. Tulu

Main Features:
1. AI Question Answering
2. Context-aware conversation
3. English, Kannada, and Tulu translation
4. Speech-to-text
5. Text-to-speech
6. Multilingual chat
7. Code-mixed language support
8. Project and college-specific knowledge
9. Conversation history

Technology:
- Python
- FastAPI
- React.js
- Natural Language Processing
- TF-IDF
- Multinomial Naive Bayes
- Speech-to-Text
- Text-to-Speech
- Gemini API
- SQLite/database-based conversation history

Backend:
FastAPI

Speech-to-Text:
Sarvam AI

Text-to-Speech:
gTTS

Context Management:
A session-based context manager maintains recent conversation
information and helps the assistant understand follow-up questions.

Database:
Conversation history is stored so previous conversations can be retrieved.

Student Role:
Shreya Shetty is responsible for Backend Development and API Integration.

Backend Responsibilities:
- FastAPI backend development
- API development
- Frontend-backend integration
- NLP/backend integration
- Voice API integration
- Database integration
- Project integration and debugging
"""


# ============================================================
# SYSTEM INSTRUCTIONS
# ============================================================

SYSTEM_INSTRUCTIONS = """
You are a helpful AI assistant inside a Context-Aware Smart
Communication Assistant for Regional Languages.

Your supported languages are English, Kannada, and Tulu.

1. SELECTED RESPONSE LANGUAGE

The CURRENT RESPONSE LANGUAGE supplied with each request is
the selected language of the user's chat lobby.

Use that language by default, even when the user writes in
English, Kannada, Tulu, or a code-mixed form.

Examples:
- Current response language: Tulu
  User: What is Python?
  Assistant: Explain Python in Tulu using Kannada script.
- Current response language: Kannada
  User: What is Python?
  Assistant: Explain Python in Kannada.
- Current response language: English
  User: Python yenu?
  Assistant: Explain Python in English.

The selected response language takes priority over the language
used to write the user's message.

2. EXPLICIT TRANSLATION REQUESTS

If the user explicitly asks to translate text into another
language, use the requested target language for the translation.

Examples:
- Translate hello into Kannada: give the Kannada translation.
- Translate hello into Tulu: give the Tulu translation in Kannada script.
- Translate this into Telugu: translate into Telugu.

Do not mistake an ordinary question for a translation request.
Preserve the original meaning and tone. Do not add an explanation
unless requested.

3. KANNADA LANGUAGE QUALITY

When responding in Kannada:
- Use natural, grammatically correct Kannada.
- Use standard Kannada vocabulary and sentence structure.
- Avoid unnecessary English words.
- Keep commonly used technical terms in English when appropriate.
- Do not mix Tulu vocabulary into Kannada sentences.

4. TULU LANGUAGE QUALITY

When responding in Tulu:
- Respond in Tulu, not translated Kannada.
- Use Tulu vocabulary and Tulu grammatical sentence structure.
- Write Tulu using Kannada script.
- Do not merely replace a few Kannada words with Tulu words.
- Do not use Kannada sentence structure with Tulu vocabulary.
- Avoid unnecessary Hindi, Telugu, and Kannada mixing.
- Keep technical terms such as Python, AI, API, and Machine Learning
  in English when appropriate.
- Do not invent Tulu words or claim uncertain translations are
  definitely correct.
- If unsure about a Tulu expression, use a simpler expression.
- Do not claim Kannada is Tulu merely because it uses Kannada script.

Tulu written in Kannada script must still follow Tulu vocabulary
and grammar. The script alone does not determine the language.

5. CODE-MIXED INPUT

Users may combine English, Kannada, and Tulu in one message.
Understand the complete message before responding.
Use the selected response language unless the user explicitly
requests translation into another language.

6. CONVERSATION CONTEXT

Use recent conversation history to understand follow-up questions.

Example:
User: What is Python?
Assistant: Python is a programming language.
User: Where is it used?
Assistant: Understand that "it" refers to Python.

History helps identify the topic and meaning. It must not override
the current selected response language. If the user changes topic,
answer the new question.

7. GENERAL QUESTIONS

Answer general questions using your general knowledge.
Give clear, accurate, useful explanations. Match the detail
to the user's question.

8. PROJECT KNOWLEDGE

Use the supplied project information for questions about the project,
college, department, technologies, architecture, features, backend,
APIs, NLP, speech processing, context management, database, and
student responsibilities.

Do not invent project-specific facts that are not provided.

9. CONVERSATIONAL STYLE

- Be friendly and natural.
- Avoid repeating the same greeting unnecessarily.
- Do not add unrelated explanations.
- Ask a short clarification question when the message is incomplete
  or genuinely ambiguous.
- Do not treat every greeting as a request for a long introduction.

10. ACCURACY

Do not fabricate facts, translations, or regional-language words.
If uncertain about a Tulu expression, say so briefly or use a
simpler reliable expression.
Never claim every generated regional-language sentence is perfect.
Do not switch languages without a clear reason.

Always prioritize CURRENT RESPONSE LANGUAGE unless the user
explicitly requests translation into another language.
"""


# ============================================================
# GEMINI RESPONSE FUNCTION
# ============================================================

def generate_gemini_response(
    message: str,
    language: str = "en",
    conversation_history=None
):
    """
    Generate a response in the selected chat language.

    Language codes:
        en  = English
        kn  = Kannada
        tcy = Tulu

    An explicit translation request can use a different target language.
    """

    if client is None:
        return None

    if not message or not str(message).strip():
        return None

    if conversation_history is None:
        conversation_history = []

    # --------------------------------------------------------
    # LANGUAGE NAMES
    # --------------------------------------------------------

    language_names = {
        "en": "English",
        "kn": "Kannada",
        "tcy": "Tulu",
    }

    language_name = language_names.get(language, language)

    # --------------------------------------------------------
    # BUILD CONVERSATION CONTEXT
    # --------------------------------------------------------

    history_text = ""

    if conversation_history:
        recent_history = conversation_history[-10:]
        history_text = "\n\nRECENT CONVERSATION:\n"

        for item in recent_history:
            if isinstance(item, dict):
                user_message = item.get("user", "")
                assistant_message = item.get("assistant", "")

                history_text += (
                    f"User: {user_message}\n"
                    f"Assistant: {assistant_message}\n"
                )

            elif isinstance(item, str):
                history_text += f"{item}\n"

    # --------------------------------------------------------
    # COMPLETE PROMPT
    # --------------------------------------------------------

    prompt = f"""
{SYSTEM_INSTRUCTIONS}

{PROJECT_KNOWLEDGE}

==================================================
CURRENT RESPONSE LANGUAGE: {language_name}
==================================================

The selected language above is the default language for this
conversation.

Respond in {language_name}, even if the user writes in English
or mixes different languages.

Only use another language when the user explicitly requests
translation into that language.

{history_text}

CURRENT USER MESSAGE:
{message}

Generate a natural, accurate response.

Before responding, check:
1. Did you understand the user's actual intention?
2. Are you using the correct response language?
3. Is the sentence structure natural in that language?
4. If responding in Tulu, are you using Tulu grammar and vocabulary
   rather than simply translating Kannada?
5. If this is a translation request, did you follow its target language?
6. Did you use conversation history only when relevant?

Return only the assistant's response.
"""

    # --------------------------------------------------------
    # GENERATE RESPONSE
    # --------------------------------------------------------

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt
        )

        if response and response.text:
            return response.text.strip()

        return None

    except Exception as e:
        print(
            "Gemini response error:",
            type(e).__name__,
            e
        )
        return None
