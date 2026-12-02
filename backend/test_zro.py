import os
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

api_key = os.getenv("ZRO_API_KEY")

if not api_key:
    raise ValueError("ZRO_API_KEY not found in .env")

client = OpenAI(
    api_key=api_key,
    base_url="https://zro.moonmath.ai/v1"
)

try:
    response = client.chat.completions.create(
        model=os.getenv("ZRO_MODEL", "deepseek-v4.1-flash"),
        messages=[
            {
                "role": "system",
                "content": "You are Cognicode, a guided programming tutor. Give hints, not complete solutions."
            },
            {
                "role": "user",
                "content": "Give me one hint for solving binary search."
            }
        ],
        temperature=0.5
    )

    print("\n--- MOONMATH API RESPONSE ---")
    print(response.choices[0].message.content)

except Exception as e:
    print("API ERROR:", str(e))