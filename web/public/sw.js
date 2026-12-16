self.addEventListener("install", (event) => {
	event.waitUntil((async () => {
		await self.skipWaiting();
	})());
});

self.addEventListener("activate", (event) => {
	event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
	const request = event.request;
	if (request.method !== "GET") return;
	event.respondWith((async () => {
		const cache = await caches.open("atomslicer-cache");
		try {
			const response = await fetch(request);
			if (response.status === 200) {
				await cache.put(event.request, response.clone());
			}
			return response;
		} catch (error) {
			const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
			if (cached) return cached;
			throw error;
		}
	})());
});