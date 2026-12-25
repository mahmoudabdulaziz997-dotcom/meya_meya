"""Provider-neutral review boundary. No model calls or grade publication here."""
from decimal import Decimal, InvalidOperation


def review_input(client, submission_id):
    """Use only a client scoped to the requesting teacher's JWT."""
    rows = (client.table("submissions")
            .select("answer_text,attachment_file_id,assignments!inner(title,instructions,max_score,marking_guides!inner(solution,rubric))")
            .eq("id", str(submission_id)).execute().data)
    if not rows:
        # The inner guide join excludes students, parents and other teachers via RLS.
        raise LookupError("A private marking guide is required")
    work = rows[0]
    task = work["assignments"]
    guide = task["marking_guides"]
    if not guide or not (guide["solution"].strip() or guide["rubric"].strip()):
        raise LookupError("Complete the marking guide first")
    if work["attachment_file_id"]:
        raise ValueError("Attachment needs manual review")
    return {
        "version": 1, "title": task["title"], "instructions": task["instructions"],
        "max_score": task["max_score"], "solution": guide["solution"],
        "rubric": guide["rubric"], "answer": work["answer_text"]
    }


def save_suggestion(client, submission_id, context, result):
    """Only insert a draft; refuse stale inputs and never overwrite teacher edits."""
    if not isinstance(result, dict) or set(result) != {"score", "feedback"}:
        raise ValueError("Expected only score and feedback")
    feedback = result["feedback"]
    if not isinstance(feedback, str) or not 1 <= len(feedback.strip()) <= 8000:
        raise ValueError("Invalid feedback")
    try:
        score = Decimal(str(result["score"]))
        if not score.is_finite() or not 0 <= score <= Decimal(str(context["max_score"])) or score != score.quantize(Decimal(".01")):
            raise ValueError("Invalid score")
    except InvalidOperation as exc:
        raise ValueError("Invalid score") from exc
    if review_input(client, submission_id) != context:
        raise ValueError("Review inputs changed")
    client.table("review_drafts").insert({
        "submission_id": str(submission_id), "score": str(score),
        "feedback": feedback.strip(), "source": "agent"
    }).execute()
