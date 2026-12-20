FROM alpine:3.21

# PocketBase, pinned. Check current version at https://pocketbase.io/ (releases
# moved off GitHub in Oct 2026 — downloads are hosted by ganigeorgiev.com).
ARG PB_VERSION=0.43.1

RUN apk add --no-cache unzip ca-certificates

ADD https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip /tmp/pb.zip
RUN unzip /tmp/pb.zip -d /pb/ && rm /tmp/pb.zip

# pb_data / pb_hooks / pb_migrations / pb_public all resolve relative to /pb
EXPOSE 8090

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090"]
