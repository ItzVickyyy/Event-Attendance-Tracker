from fastapi import APIRouter

from app.api.routes import (
    academic_catalog,
    academic_programs,
    academic_registry,
    academic_sections,
    activity,
    attendance,
    attendance_corrections,
    attendance_sessions,
    attendee_credentials,
    attendee_relationships,
    attendees,
    backups,
    class_representatives,
    developer,
    event_registrations,
    events,
    import_batches,
    login,
    notifications,
    organizations,
    people,
    private,
    public_student_qr,
    reports,
    roster,
    students,
    users,
    utils,
)
from app.core.config import settings

api_router = APIRouter()
api_router.include_router(login.router)
api_router.include_router(developer.router)
api_router.include_router(activity.router)
api_router.include_router(notifications.router)
api_router.include_router(users.router)
api_router.include_router(utils.router)
api_router.include_router(organizations.router)
api_router.include_router(academic_programs.router)
api_router.include_router(academic_sections.router)
api_router.include_router(academic_catalog.router)
api_router.include_router(academic_registry.router)
api_router.include_router(people.router)
api_router.include_router(students.router)
api_router.include_router(attendees.router)
api_router.include_router(attendee_credentials.router)
api_router.include_router(attendee_relationships.router)
api_router.include_router(events.router)
api_router.include_router(roster.router)
api_router.include_router(event_registrations.router)
api_router.include_router(attendance.router)
api_router.include_router(attendance_sessions.router)
api_router.include_router(attendance_corrections.router)
api_router.include_router(class_representatives.router)
api_router.include_router(import_batches.router)
api_router.include_router(reports.router)
api_router.include_router(backups.router)

if settings.FASTAPI_ENV in ("development", "test"):
    api_router.include_router(private.router)

api_router.include_router(public_student_qr.router)
