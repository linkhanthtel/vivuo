import os
from typing import List, Optional
from dotenv import load_dotenv
import httpx
from sqlalchemy.orm import Session
from models import Goal, ProgressLog

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
HUGGINGFACE_API_KEY = os.getenv("HUGGINGFACE_API_KEY")


async def get_ai_insights(
    db: Session,
    user_id: int,
    goal_id: Optional[int] = None,
    query: Optional[str] = None
) -> dict:
    """
    Get AI-powered insights using free services.
    Falls back to rule-based insights if API keys are not available.
    """
    # Get relevant data
    if goal_id:
        goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user_id).first()
        if not goal:
            return {"insights": [], "suggestions": [], "summary": "Goal not found"}
        
        progress_logs = db.query(ProgressLog).filter(
            ProgressLog.goal_id == goal_id
        ).order_by(ProgressLog.date.desc()).limit(10).all()
        
        context = {
            "goal": goal,
            "progress_logs": progress_logs,
            "completion_rate": (goal.current_hours / goal.target_hours * 100) if goal.target_hours > 0 else 0
        }
    else:
        goals = db.query(Goal).filter(Goal.user_id == user_id).all()
        all_progress = db.query(ProgressLog).filter(
            ProgressLog.user_id == user_id
        ).order_by(ProgressLog.date.desc()).limit(20).all()
        
        context = {
            "goals": goals,
            "progress_logs": all_progress,
            "total_goals": len(goals),
            "active_goals": len([g for g in goals if g.status == "active"])
        }
    
    # Try OpenAI first (if API key available)
    if OPENAI_API_KEY:
        try:
            return await _get_openai_insights(context, query)
        except Exception as e:
            print(f"OpenAI error: {e}")
            # Fall through to rule-based
    
    # Try Hugging Face (if API key available)
    if HUGGINGFACE_API_KEY:
        try:
            return await _get_huggingface_insights(context, query)
        except Exception as e:
            print(f"Hugging Face error: {e}")
            # Fall through to rule-based
    
    # Fallback to rule-based insights (always free)
    return _get_rule_based_insights(context, query)


async def _get_openai_insights(context: dict, query: Optional[str]) -> dict:
    """Get insights from OpenAI API"""
    if not OPENAI_API_KEY:
        raise ValueError("OpenAI API key not available")
    
    # Build prompt
    prompt = _build_prompt(context, query)
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "gpt-3.5-turbo",
                "messages": [
                    {"role": "system", "content": "You are a helpful productivity coach. Provide concise, actionable insights."},
                    {"role": "user", "content": prompt}
                ],
                "max_tokens": 500,
                "temperature": 0.7
            },
            timeout=30.0
        )
        response.raise_for_status()
        result = response.json()
        
        content = result["choices"][0]["message"]["content"]
        return _parse_ai_response(content)


async def _get_huggingface_insights(context: dict, query: Optional[str]) -> dict:
    """Get insights using Hugging Face Inference API (free tier available)"""
    if not HUGGINGFACE_API_KEY:
        raise ValueError("Hugging Face API key not available")
    
    # Use a text generation model
    prompt = _build_prompt(context, query)
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api-inference.huggingface.co/models/gpt2",
            headers={
                "Authorization": f"Bearer {HUGGINGFACE_API_KEY}",
                "Content-Type": "application/json"
            },
            json={"inputs": prompt, "parameters": {"max_length": 200}},
            timeout=30.0
        )
        response.raise_for_status()
        # Hugging Face returns different format, use rule-based for now
        return _get_rule_based_insights(context, query)


def _build_prompt(context: dict, query: Optional[str]) -> str:
    """Build prompt for AI services"""
    if "goal" in context:
        goal = context["goal"]
        prompt = f"""
        Learning Goal: {goal.title}
        Description: {goal.description or 'N/A'}
        Category: {goal.category or 'N/A'}
        Progress: {goal.current_hours:.1f} / {goal.target_hours:.1f} hours ({context['completion_rate']:.1f}%)
        Status: {goal.status}
        
        Recent Progress Logs:
        """
        for log in context["progress_logs"][:5]:
            prompt += f"- {log.date.strftime('%Y-%m-%d')}: {log.hours_spent} hours - {log.notes or 'No notes'}\n"
    else:
        prompt = f"""
        User has {context['total_goals']} goals, {context['active_goals']} active.
        Recent progress across all goals:
        """
        for log in context["progress_logs"][:10]:
            prompt += f"- {log.date.strftime('%Y-%m-%d')}: {log.hours_spent} hours\n"
    
    if query:
        prompt += f"\nUser question: {query}\n"
    
    prompt += "\nProvide 3-5 actionable insights and 3-5 suggestions for improvement."
    return prompt


def _parse_ai_response(content: str) -> dict:
    """Parse AI response into structured format"""
    # Simple parsing - can be improved
    lines = content.split("\n")
    insights = []
    suggestions = []
    current_section = None
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if "insight" in line.lower() or "observation" in line.lower():
            current_section = "insights"
        elif "suggestion" in line.lower() or "recommendation" in line.lower():
            current_section = "suggestions"
        elif line.startswith("-") or line.startswith("*") or line[0].isdigit():
            clean_line = line.lstrip("-*0123456789. ").strip()
            if current_section == "insights" and clean_line:
                insights.append(clean_line)
            elif current_section == "suggestions" and clean_line:
                suggestions.append(clean_line)
        elif current_section == "insights" and len(insights) < 5:
            insights.append(line)
        elif current_section == "suggestions" and len(suggestions) < 5:
            suggestions.append(line)
    
    # Fallback: split by sentences if parsing failed
    if not insights and not suggestions:
        sentences = content.split(". ")
        insights = sentences[:3]
        suggestions = sentences[3:6] if len(sentences) > 3 else []
    
    return {
        "insights": insights[:5] or ["Analyze your progress patterns regularly."],
        "suggestions": suggestions[:5] or ["Set specific daily goals.", "Track your time consistently."],
        "summary": content[:200] if len(content) > 200 else content
    }


def _get_rule_based_insights(context: dict, query: Optional[str]) -> dict:
    """Generate rule-based insights (always free, no API needed)"""
    insights = []
    suggestions = []
    
    if "goal" in context:
        goal = context["goal"]
        progress_logs = context["progress_logs"]
        completion_rate = context["completion_rate"]
        
        # Insights
        if completion_rate >= 80:
            insights.append(f"Great progress! You're {completion_rate:.1f}% towards your goal.")
        elif completion_rate >= 50:
            insights.append(f"You're halfway there! {completion_rate:.1f}% complete.")
        elif completion_rate < 20:
            insights.append("You're just getting started. Keep building momentum!")
        
        if goal.target_hours > 0:
            remaining = goal.target_hours - goal.current_hours
            if remaining > 0:
                insights.append(f"About {remaining:.1f} hours remaining to reach your target.")
        
        if len(progress_logs) > 0:
            recent_hours = sum([log.hours_spent for log in progress_logs[:7]])
            insights.append(f"You've logged {recent_hours:.1f} hours in recent sessions.")
        
        # Suggestions
        if len(progress_logs) == 0:
            suggestions.append("Start logging your progress to track improvement.")
        elif len(progress_logs) < 3:
            suggestions.append("Try to log progress more consistently for better insights.")
        
        if completion_rate < 50 and goal.deadline:
            suggestions.append("Consider breaking down your goal into smaller milestones.")
        
        suggestions.append("Review your notes to identify what learning methods work best.")
        suggestions.append("Set aside dedicated time each day for this goal.")
    else:
        goals = context["goals"]
        active_goals = [g for g in goals if g.status == "active"]
        
        insights.append(f"You have {len(active_goals)} active learning goals.")
        
        if len(active_goals) > 5:
            insights.append("You have many active goals. Consider focusing on fewer at a time.")
        
        total_progress = sum([log.hours_spent for log in context["progress_logs"][:30]])
        if total_progress > 0:
            insights.append(f"You've logged {total_progress:.1f} hours of learning recently.")
        
        suggestions.append("Prioritize your goals based on importance and deadlines.")
        suggestions.append("Balance your time across different learning areas.")
        if len(active_goals) == 0:
            suggestions.append("Create a new learning goal to get started!")
    
    return {
        "insights": insights[:5],
        "suggestions": suggestions[:5],
        "summary": f"Generated {len(insights)} insights and {len(suggestions)} suggestions based on your progress."
    }

