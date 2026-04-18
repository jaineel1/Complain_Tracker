from fastapi import FastAPI
from pydantic import BaseModel
import joblib
import pandas as pd
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
import os

app = FastAPI()

# Load models safely
if os.path.exists('models/tfidf_vectorizer.pkl') and os.path.exists('models/category_model.pkl'):
    vectorizer = joblib.load('models/tfidf_vectorizer.pkl')
    category_model = joblib.load('models/category_model.pkl')
else:
    vectorizer = None
    category_model = None

analyzer = SentimentIntensityAnalyzer()

class ComplaintInput(BaseModel):
    text: str

class ComplaintOutput(BaseModel):
    category: str
    priority: str
    sentiment: float
    recommendation: str
    validation_flag: bool
    explanation: str

@app.post("/analyze", response_model=ComplaintOutput)
def analyze_complaint(complaint: ComplaintInput):
    text = complaint.text
    lower_text = text.lower()
    
    # --- 1. Classification Agent ---
    if vectorizer and category_model:
        vec = vectorizer.transform([text])
        category = category_model.predict(vec)[0]
    else:
        category = "Unknown"
    
    # --- Keyword-based override for common misclassifications ---
    product_keywords = ["product", "item", "device", "appliance", "gadget", "machine", "stopped working", "malfunctioning", "defective", "not working", "broken product"]
    packaging_keywords = ["box", "packaging", "package", "wrapper", "seal", "carton", "damaged packaging", "broken box"]
    trade_keywords = ["bulk order", "pricing", "trade", "wholesale", "inquiry", "quote", "discount"]
    
    product_score = sum(1 for kw in product_keywords if kw in lower_text)
    packaging_score = sum(1 for kw in packaging_keywords if kw in lower_text)
    trade_score = sum(1 for kw in trade_keywords if kw in lower_text)
    
    # Override only if there's a clear keyword signal
    if product_score > packaging_score and product_score > trade_score and product_score >= 1:
        category = "Product"
    elif packaging_score > product_score and packaging_score > trade_score and packaging_score >= 1:
        category = "Packaging"
    elif trade_score > product_score and trade_score > packaging_score and trade_score >= 1:
        category = "Trade"

    # --- Sentiment Analysis ---
    sentiment_dict = analyzer.polarity_scores(text)
    sentiment_score = sentiment_dict['compound']

    # --- 2. Priority Agent ---
    priority = "Low"
    lower_text = text.lower()
    
    if sentiment_score < -0.5 or "urgent" in lower_text or "broken" in lower_text or "damaged" in lower_text:
        priority = "High"
    elif sentiment_score < -0.1 or "poor" in lower_text or "defective" in lower_text:
        priority = "Medium"

    # --- 3. Recommendation Agent ---
    recommendation = "Provide info"
    if category == "Product" and priority == "High":
        recommendation = "Replace + escalate to supervisor"
    elif category == "Product" and priority == "Medium":
        recommendation = "Troubleshoot and resolve"
    elif category == "Packaging" and priority in ["High", "Medium"]:
        recommendation = "Apologize and arrange return/logistics"
    elif category == "Trade":
        recommendation = "Route to sales/pricing team"
        
    # --- 4. QA Validation Agent ---
    validation_flag = False
    if category == "Trade" and priority == "High" and sentiment_score > 0:
        validation_flag = True # High priority positive sentiment trade query is unusual
    if "broken" in lower_text and category != "Packaging" and category != "Product":
        validation_flag = True
        
    # --- 5. Explainability Engine ---
    explanation = f"Classified as '{category}' via ML model. Priority '{priority}' derived from sentiment score ({sentiment_score:.2f}) and keywords. Recommendation generated via rule engine."

    return ComplaintOutput(
        category=category,
        priority=priority,
        sentiment=sentiment_score,
        recommendation=recommendation,
        validation_flag=validation_flag,
        explanation=explanation
    )
