"""LangGraph wiring.

One call to `run_turn(state)` == one conversational turn:

    phase "init"       -> analyze_context -> plan_questions -> ask_question -> END
    phase "ready"      -> ask_question -> END                       (analysis done at link creation)
    phase "interview"  -> decide -> followup/clarify -> END
                                  -> next -> advance_topic -> ask_question -> END
                                  -> wrap_up -> END
"""
from langgraph.graph import END, START, StateGraph

from .nodes import (
    advance_topic,
    analyze_context,
    ask_question,
    decide,
    plan_questions,
    wrap_up,
)
from .state import InterviewState


def route_entry(state: InterviewState) -> str:
    phase = state.get("phase", "init")
    if phase == "init":
        return "analyze_context"
    if phase == "ready":
        return "ask_question"
    return "decide"


def route_after_decide(state: InterviewState) -> str:
    return {
        "followup": "end",
        "clarify": "end",
        "next": "advance_topic",
        "wrap_up": "wrap_up",
    }.get(state.get("action", "next"), "advance_topic")


def build_graph():
    g = StateGraph(InterviewState)
    g.add_node("analyze_context", analyze_context)
    g.add_node("plan_questions", plan_questions)
    g.add_node("ask_question", ask_question)
    g.add_node("decide", decide)
    g.add_node("advance_topic", advance_topic)
    g.add_node("wrap_up", wrap_up)

    g.add_conditional_edges(
        START,
        route_entry,
        {"analyze_context": "analyze_context", "ask_question": "ask_question", "decide": "decide"},
    )
    g.add_edge("analyze_context", "plan_questions")
    g.add_edge("plan_questions", "ask_question")
    g.add_edge("ask_question", END)
    g.add_conditional_edges(
        "decide",
        route_after_decide,
        {"end": END, "advance_topic": "advance_topic", "wrap_up": "wrap_up"},
    )
    g.add_edge("advance_topic", "ask_question")
    g.add_edge("wrap_up", END)
    return g.compile()


interview_graph = build_graph()


async def run_turn(state: InterviewState) -> InterviewState:
    return await interview_graph.ainvoke(state)


async def prepare_state(state: InterviewState) -> InterviewState:
    """Run the slow part (CV-vs-JD analysis + question plan) ahead of time, so the
    candidate hears the greeting almost instantly when they open the link."""
    state = dict(state)
    state.update(await analyze_context(state))
    state.update(await plan_questions(state))
    return state
