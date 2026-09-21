# Development image: runs the app with hot reload via `dotnet watch`.
# See Phase 8 for a production-optimized, multi-stage build.
FROM mcr.microsoft.com/dotnet/sdk:10.0

WORKDIR /app

COPY ShiftMate.Server.csproj .
RUN dotnet restore ShiftMate.Server.csproj

COPY . .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

CMD ["dotnet", "watch", "run", "--no-launch-profile", "--urls", "http://+:8080"]
