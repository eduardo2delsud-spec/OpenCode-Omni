FROM node:22-alpine

RUN apk add --no-cache tzdata chromium nss freetype harfbuzz ca-certificates font-noto

# Alpine chromium needs --no-sandbox to work
RUN rm -f /bin/setpriv && \
    echo '#!/bin/sh' > /usr/local/bin/chromium && \
    echo 'exec /usr/bin/chromium-browser --no-sandbox --disable-dev-shm-usage "$@"' >> /usr/local/bin/chromium && \
    chmod +x /usr/local/bin/chromium

ENV PUPPETEER_EXECUTABLE_PATH=/usr/local/bin/chromium
ENV REMOTION_BROWSER=chromium

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY src ./src

EXPOSE 3021

CMD ["node", "src/index.js"]
