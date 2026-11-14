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

def create_code(code: str):
    with open("test.py", "w") as file:
        file.write(code)
    return "Code saved at test.py"


tools: dict[str, Callable] = {
    "schedule": schedule,
    "calculate": calculate,
    "create_code": create_code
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
    },
    {
            "type": "function",
            "function": {
                "name": "create_code",
                "description": "Save a python code file",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "code": {"type": "string"}
                    },
                    "required": ["code"]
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
    """
    ChatCompletion(id='*******',
                   choices=[Choice(finish_reason='stop', index=0, logprobs=None, message=ChatCompletionMessage(content='Oi! Como posso te ajudar?', refusal=None, role='assistant', annotations=None, audio=None, function_call=None, tool_calls=None))],
                   created=****,
                   model='qwen/qwen3.8-27b',
                   object='chat.completion',
                   metadata=None,
                   moderation=None,
                   service_tier='on_demand',
                   system_fingerprint='fp_8999620a6e',
                   usage=CompletionUsage(completion_tokens=8, prompt_tokens=371, total_tokens=379, completion_tokens_details=None, prompt_tokens_details=None, queue_time=0.277392552, prompt_time=0.030018809, completion_time=0.016646602, total_time=0.046665411),
                   usage_breakdown=None,
                   x_groq={'id': '*****', 'seed': *****})
    """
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
    # print(response)

    message = response.choices[0].message

    if message.tool_calls:
        for call in message.tool_calls:
            args = json.loads(call.function.arguments)

            result = execute(
                call.function.name,
                **args
            )

            print(f"Lumio: Executei {call.function.name} e o resultado foi {result}")
    else:
        """
        message = this is a return of message
        ChatCompletionMessage(content='Oi! Como posso te ajudar hoje?',
                                refusal=None, role='assistant',
                                annotations=None, audio=None,
                                function_call=None,
                                tool_calls=None)
        """
        print(f"Lumio: {message.content}")

if __name__ == "__main__":
    try:
        print("Lumio: How can i help you today?")
        while True:
            prompt = input("You: ")
            agent(prompt)
    except KeyboardInterrupt:
        print()
        print("Thank you for using Lumio!")