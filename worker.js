export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        try {
            // Health check API
            if (url.pathname === "/api/health") {
                const result = await env.DB
                    .prepare("SELECT 1 AS connected")
                    .first();

                return Response.json({
                    status: "ok",
                    backend: "Cloudflare Worker",
                    databaseBound: true,
                    databaseConnected: result.connected === 1
                });
            }

            // Fetch all medicines
            if (
                url.pathname === "/api/medicines" &&
                request.method === "GET"
            ) {
                const { results } = await env.DB
                    .prepare("SELECT * FROM medicines ORDER BY name")
                    .all();

                return Response.json({
                    success: true,
                    count: results.length,
                    medicines: results
                }, {
                    headers: {
                        "Cache-Control": "no-store"
                    }
                });
            }

            // Unknown API
            if (url.pathname.startsWith("/api/")) {
                return Response.json({
                    error: "API route not found"
                }, { status: 404 });
            }

            // Serve existing website
            return env.ASSETS.fetch(request);

        } catch (error) {
            console.error(error.message);

            return Response.json({
                success: false,
                error: "Internal server error"
            }, { status: 500 });
        }
    }
};