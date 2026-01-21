export default {
	pwd: 'hklist',

	xorDecrypt(data, key) {
		let output = '';
		let keyLen = key.length;

		for (let i = 0; i < data.length; i++) {
			output += String.fromCharCode(data.charCodeAt(i) ^ key.charCodeAt(i % keyLen));
		}

		return output;
	},
	async fetch(request) {
		return this.fetchAndApply(request).catch((err) => {
			console.error(err);
			return new Response(JSON.stringify(err.stack), {
				status: 500,
				headers: { 'Content-Type': 'application/json' },
			});
		});
	},
	async fetchAndApply(request) {
		if (request.method === 'OPTIONS') {
			return new Response('', {
				status: 200,
				headers: {
					'Access-Control-Allow-Origin': '*',
					'Access-Control-Allow-Headers': '*',
					'Access-Control-Allow-Methods': 'GET, POST, PUT, HEAD, OPTIONS',
				},
			});
		}

		const URLObj = new URL(decodeURI(request.url));
		const url = URLObj.searchParams.get('url');
		if (!url) return new Response("Access denied: did't provide url", { status: 403 });

		const decodedUrl = atob(url);
		const actualUrlStr = this.xorDecrypt(decodedUrl, this.pwd);

		let actualUrl;
		try {
			actualUrl = new URL(actualUrlStr);
		} catch (error) {
			return new Response('Access denied: password not match', { status: 403 });
		}

		const newHeaders = new Headers();
		for (let pair of request.headers.entries()) {
			if (pair[0].includes('host')) {
				newHeaders.append('host', actualUrl.hostname);
			} else if (pair[0].includes('referer')) {
				newHeaders.append('referer', actualUrlStr);
			} else if (!pair[0].startsWith('cf-')) {
				newHeaders.append(pair[0], pair[1]);
			}
		}

		const modifiedRequest = new Request(actualUrlStr, {
			headers: newHeaders,
			method: request.method,
			redirect: 'manual',
		});

		let response = await fetch(modifiedRequest);

		if ([301, 302, 303, 307, 308].includes(response.status)) {
			const newUrl = response.headers.get('location');

			const modifiedRequest = new Request(newUrl, {
				headers: newHeaders,
				method: request.method,
				redirect: 'manual',
			});

			response = await fetch(modifiedRequest);
		}

		const body = response.body;

		const modifiedResponse = new Response(body, {
			status: response.status,
			statusText: response.statusText,
			headers: response.headers,
		});

		modifiedResponse.headers.set('Access-Control-Allow-Origin', '*');
		modifiedResponse.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
		modifiedResponse.headers.set('Access-Control-Allow-Headers', '*');

		return modifiedResponse;
	},
};
