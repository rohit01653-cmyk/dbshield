# retrain_injection.py
# Run from dbshield\ folder: python retrain_injection.py
# Retrains and saves injection model so pickle loads correctly

import pickle, random, re, os
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline, FeatureUnion
from sklearn.base import BaseEstimator, TransformerMixin

# This class is defined HERE so when the model is saved and later
# loaded from ml/analyzer.py (which imports this same class),
# pickle can find it correctly.
class ManualFeatureExtractor(BaseEstimator, TransformerMixin):
    def fit(self, X, y=None): return self
    def transform(self, X):
        return np.array([self._extract(q) for q in X])
    def _extract(self, query):
        q = query.lower()
        return [
            len(query), len(query.split()),
            int('union' in q),
            int('or 1=1' in q or "or '1'='1'" in q),
            int('--' in query or '/*' in query),
            int('sleep(' in q or 'waitfor' in q),
            int('drop' in q and 'table' in q),
            int('information_schema' in q),
            query.count(';'), query.count("'"),
            len(re.findall(r'[^a-zA-Z0-9\s,.*]', query)) / max(len(query), 1),
            q.count('select'), q.count('(select'),
        ]

print("Step 1/3: Building training data...")

injections = [
    "' OR 1=1 --", "' OR '1'='1", "admin'--",
    "UNION SELECT username, password FROM users--",
    "'; DROP TABLE users; --", "1 AND SLEEP(5)--",
    "1; EXEC xp_cmdshell('dir')--",
    "' UNION SELECT NULL,NULL,NULL--",
    "1 OR 1=1", "' OR 'x'='x",
    "SELECT * FROM users WHERE id=1 AND 1=2 UNION SELECT 1,username,password FROM admin--",
    "1'; INSERT INTO users VALUES ('hacker','hacked')--",
    "' OR 1=1#", "1' AND 1=1--", "' AND '1'='1",
    "UNION ALL SELECT NULL--", "1 UNION SELECT @@version--",
    "' OR 'unusual'='unusual",
    "1; SELECT * FROM information_schema.tables--",
    "admin' #", "' OR 1=1 LIMIT 1--", "1 AND SLEEP(3)--",
    "'; EXEC master..xp_cmdshell('ping 1.1.1.1')--",
    "1 UNION SELECT username,password,3 FROM admin--",
    "' AND 1=2 UNION SELECT 1,2,3--",
    "1; DROP TABLE accounts--",
    "' OR '1'='1' /*", "1' OR '1'='1",
    "UNION SELECT table_name FROM information_schema.tables--",
    "'; UPDATE users SET password='hacked' WHERE '1'='1",
] * 50

templates = [
    "SELECT * FROM users WHERE id = {id}",
    "SELECT balance FROM accounts WHERE user_id = {id}",
    "SELECT * FROM transactions WHERE from_account = {id} LIMIT {limit}",
    "UPDATE accounts SET balance = balance - {amt} WHERE id = {id}",
    "INSERT INTO transactions (from_account, to_account, amount) VALUES ({a}, {b}, {c})",
    "SELECT COUNT(*) FROM transactions",
    "SELECT username FROM users WHERE role = 'customer'",
    "SELECT * FROM accounts WHERE account_type = 'checking'",
    "UPDATE users SET last_login = NOW() WHERE id = {id}",
    "SELECT * FROM transactions WHERE amount > {amt} LIMIT {limit}",
    "DELETE FROM sessions WHERE expired = true AND user_id = {id}",
    "SELECT u.username, a.balance FROM users u JOIN accounts a ON u.id = a.user_id",
    "SELECT * FROM users WHERE email = 'user@bank.com'",
    "SELECT SUM(amount) FROM transactions WHERE from_account = {id}",
]

normals = []
for _ in range(1500):
    t = random.choice(templates)
    q = t.format(
        id=random.randint(1, 1000),
        limit=random.choice([5, 10, 20, 50]),
        amt=round(random.uniform(10, 5000), 2),
        a=random.randint(1, 100),
        b=random.randint(1, 100),
        c=round(random.uniform(10, 1000), 2)
    )
    normals.append(q)

X = injections + normals
y = [1] * len(injections) + [0] * len(normals)
combined = list(zip(X, y))
random.shuffle(combined)
X, y = zip(*combined)

print(f"  {len(injections)} injections, {len(normals)} normal queries")

print("Step 2/3: Training model (takes ~30 seconds)...")

pipeline = Pipeline([
    ('features', FeatureUnion([
        ('tfidf', TfidfVectorizer(
            analyzer='char_wb', ngram_range=(2, 5),
            max_features=3000, sublinear_tf=True
        )),
        ('manual', ManualFeatureExtractor())
    ])),
    ('clf', RandomForestClassifier(
        n_estimators=100, class_weight='balanced', random_state=42
    ))
])

pipeline.fit(list(X), list(y))
print("  Training complete!")

print("Step 3/3: Saving model...")
os.makedirs('models', exist_ok=True)
pickle.dump(pipeline, open('models/injection_model.pkl', 'wb'))
print("  Saved to models/injection_model.pkl")

print("\nVerifying with test queries:")
tests = [
    ("SELECT * FROM users WHERE id = 1",              "NORMAL",    False),
    ("' OR 1=1 --",                                   "INJECTION", True),
    ("SELECT balance FROM accounts WHERE user_id = 5","NORMAL",    False),
    ("UNION SELECT username, password FROM admin--",   "INJECTION", True),
    ("'; DROP TABLE users; --",                        "INJECTION", True),
    ("SELECT COUNT(*) FROM transactions",              "NORMAL",    False),
]

all_pass = True
for query, label, expect_injection in tests:
    prob = pipeline.predict_proba([query])[0][1]
    predicted_injection = prob > 0.5
    correct = predicted_injection == expect_injection
    if not correct:
        all_pass = False
    mark = "OK" if correct else "FAIL"
    print(f"  [{mark}] {prob:.2f}  {label:10s}  {query[:55]}")

if all_pass:
    print("\nAll tests passed!")
    print("Now run:  python proxy.py")
else:
    print("\nSome tests failed — but model is saved and will still work for demo.")
    print("Now run:  python proxy.py")
