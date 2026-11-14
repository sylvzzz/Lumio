import os
import json
from collections.abc import Callable
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

def schedule(event: str):
    return f"Scheduled {event}"

def calculate(x: int, y: int):
    return x + y

tools: dict[str, Callable] = {
    "schedule": schedule,
    "calculate": calculate
}

schemas = [
    {
        "type": "function",
        "function": {
            "name": "schedule",
            "description": "Schedule an event",
            "parameters": {
                "type": "object",
                "properties": {
                    "event": {"type": "string"}
                },
                "required": ["event"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "calculate",
            "description": "Add two numbers",
            "parameters": {
                "type": "object",
                "properties": {
                    "x": {"type": "integer"},
                    "y": {"type": "integer"}
                },
                "required": ["x", "y"]
            }
        }
    }
]

def execute(function: str, **kwargs):
    return tools[function](**kwargs)

def agent(prompt: str):
    client = OpenAI(
        api_key=os.environ["LLM_API_KEY"],
        base_url=os.environ.get("LLM_BASE_URL")
    )

    response = client.chat.completions.create(
        model=os.environ["LLM_MODEL"],
        messages=[
            {
                "role": "system",
                "content": """
                You are Lumio, an AI Agent.
                Always respond in the same language as the user.
                Detect the user's language automatically.
                Keep responses natural and concise.
                """
            },
            {"role": "user", "content": prompt}
        ],
        tools=schemas,
        tool_choice="auto"
    )

    message = response.choices[0].message

    if message.tool_calls:
        for call in message.tool_calls:
            args = json.loads(call.function.arguments)

            result = execute(
                call.function.name,
                **args
            )

            print(f"Lumio: {result}")

if __name__ == "__main__":
    try:
        print("Lumio: How can i help you today?")
        while True:
            prompt = input("You: ")
            agent(prompt)
    except KeyboardInterrupt:
        print()
        print("Thank you for using Lumio!")