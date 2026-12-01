# syntax=docker/dockerfile:1
# Build context: backend/. Seed posts are mounted at /app/seed/posts.json by infrastructure/compose.yaml.

FROM maven:3-eclipse-temurin-25 AS build
WORKDIR /build
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package

FROM eclipse-temurin:25-jre
RUN groupadd --system studio && useradd --system --gid studio studio \
    && mkdir -p /data/uploads && chown studio:studio /data/uploads
WORKDIR /app
COPY --from=build /build/target/studio-api.jar app.jar
USER studio
ENV API_PORT=8080 \
    UPLOADS_DIR=/data/uploads \
    SEED_FILE=/app/seed/posts.json \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
