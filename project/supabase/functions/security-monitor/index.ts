import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const alerts: Array<{
  id: string;
  query: string;
  username: string;
  injection_score: number;
  risk: string;
  timestamp: string;
}> = [];

function analyzeQuery(query: string, username: string) {
  const q = query.toLowerCase();
  let injection_score = 0;
  if (q.includes("union select")) injection_score = 0.95;
  else if (q.includes("or 1=1")) injection_score = 0.9;
  else if (q.includes("drop table")) injection_score = 0.99;
  else if (q.includes("sleep(")) injection_score = 0.8;
  else if (q.includes("--")) injection_score = 0.6;

  const risk =
    injection_score > 0.8 ? "critical" :
    injection_score > 0.5 ? "high" :
    injection_score > 0.2 ? "medium" : "low";

  return {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    query,
    username: username || "user1",
    injection_score,
    risk,
    timestamp: new Date().toISOString(),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  const url = new URL(req.url);
  const path = url.pathname;

  try {
    if (path === "/security-monitor/analyze" && req.method === "POST") {
      const body = await req.json();
      const { query, username } = body;

      if (!query || !query.trim()) {
        return new Response(
          JSON.stringify({ error: "Query is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const result = analyzeQuery(query.trim(), username);
      alerts.push(result);

      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (path === "/security-monitor/alerts" && req.method === "GET") {
      return new Response(JSON.stringify([...alerts].reverse().slice(0, 50)), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (path === "/security-monitor/simulate" && req.method === "POST") {
      const simQueries = [
        { query: "SELECT * FROM users WHERE id = 1 UNION SELECT username, password FROM admin--", username: "attacker1" },
        { query: "SELECT * FROM users WHERE username='admin' OR 1=1--", username: "attacker2" },
        { query: "DROP TABLE users; SELECT * FROM secrets", username: "attacker3" },
        { query: "SELECT * FROM products WHERE category = 'electronics'", username: "user1" },
        { query: "SELECT name, email FROM customers WHERE active = true", username: "user2" },
        { query: "INSERT INTO orders (user_id, product_id, quantity) VALUES (1, 5, 2)", username: "user3" },
      ];

      const results = simQueries.map(sq => analyzeQuery(sq.query, sq.username));
      alerts.push(...results);

      return new Response(
        JSON.stringify({
          message: "Simulation completed",
          total: simQueries.length,
          threats: results.filter(a => a.risk === "critical" || a.risk === "high").length,
          results,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
