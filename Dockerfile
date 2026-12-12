# One image for every service. docker-compose.yml picks the service each
# container runs. The services need Node.js and their packages: pg, the
# cart's Postgres driver; nodemailer, which sends email; pdfkit, which
# makes the quote's PDF file; graphql and @grpc/grpc-js, the catalogue's
# GraphQL and gRPC doors.
FROM node:24-alpine
WORKDIR /shoplab
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY packages packages
COPY services services
USER node
