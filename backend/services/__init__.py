"""Business logic shared by the HTTP routes and the agent simulation."""


class ServiceError(Exception):
    """A user-facing failure that maps to an HTTP status code."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status
