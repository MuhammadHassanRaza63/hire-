"""Text-only interview in your terminal - test the agent without any audio.

    cd backend
    python -m agent.cli
    python -m agent.cli --jd my_jd.txt --cv my_cv.txt --name "Ali Khan" --questions 4
"""
import argparse
import asyncio
import json
from pathlib import Path

from . import config
from .evaluation import generate_report
from .graph import prepare_state, run_turn

SAMPLES = Path(__file__).parent / "samples"


async def main():
    p = argparse.ArgumentParser()
    p.add_argument("--jd", default=str(SAMPLES / "jd.txt"))
    p.add_argument("--cv", default=str(SAMPLES / "cv.txt"))
    p.add_argument("--name", default="Ayesha Malik")
    p.add_argument("--title", default="Machine Learning Engineer")
    p.add_argument("--questions", type=int, default=4)
    args = p.parse_args()

    state = {
        "jd_text": Path(args.jd).read_text(encoding="utf-8"),
        "cv_text": Path(args.cv).read_text(encoding="utf-8"),
        "candidate_name": args.name,
        "job_title": args.title,
        "company_name": "Demo Co",
        "max_questions": args.questions,
        "max_minutes": config.DEFAULT_MAX_MINUTES,
        "elapsed_seconds": 0,
        "phase": "init",
        "transcript": [],
        "turn_notes": [],
    }

    print("Analysing CV vs JD and planning questions...")
    state = await prepare_state(state)
    print(json.dumps(state["analysis"], indent=2))
    print("\nPlan:", [t["topic"] for t in state["plan"]])

    state = await run_turn(state)
    print(f"\nAI: {state['reply']}")

    while state["phase"] != "done":
        answer = input("\nYou: ").strip()
        if not answer:
            continue
        state["candidate_input"] = answer
        state = await run_turn(state)
        print(f"\nAI: {state['reply']}   [action: {state.get('action')}]")

    print("\nGenerating report...\n")
    print(json.dumps(await generate_report(state), indent=2))


if __name__ == "__main__":
    asyncio.run(main())
