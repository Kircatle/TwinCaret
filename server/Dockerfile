FROM rust:1.94-bookworm AS server
WORKDIR /app
COPY Cargo.* ./
COPY server/ server/
RUN cargo build --release -p twincaret

FROM debian:bookworm-slim
WORKDIR /app
ENV LISTEN_ADDR=0.0.0.0:8080
EXPOSE 8080
COPY --from=server /app/target/release/twincaret /usr/local/bin/twincaret
USER 65534:65534
ENTRYPOINT ["twincaret"]
