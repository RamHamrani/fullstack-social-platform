import UserProfileCard from "../components/UserProfileCard";
import { render, screen, fireEvent } from "@testing-library/react";

describe("UserProfileCard", () => {
  const mockProps = {
    name: "John Doe",
    communityTag: "@johndoe",
    bio: "This is a bio.",
    profileImage: "https://example.com/profile.jpg",
    stats: { posts: 10, followers: 100, following: 50 },
    achievements: [
      { id: "1", title: "Gold Medalist", subtitle: "2023 Nationals", iconType: "Gold Medalist" }
    ],
    isEditing: false,
    onFieldChange: () => {},
    onAchievementChange: () => {},
    onAddAchievement: () => {},
    onRemoveAchievement: () => {},
  };

  test("renders user profile information correctly", () => {
    render(<UserProfileCard {...mockProps} />);
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText("@johndoe")).toBeInTheDocument();
    expect(screen.getByText("This is a bio.")).toBeInTheDocument();
    expect(screen.getByText("POSTS")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWERS")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWING")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();
    expect(screen.getByText("Gold Medalist")).toBeInTheDocument();
    expect(screen.getByText("2023 Nationals")).toBeInTheDocument();
  });

  test("renders default dash values when stats are null", () => {
    const nullStatsProps = { ...mockProps, stats: { posts: null, followers: null, following: null } };
    render(<UserProfileCard {...nullStatsProps} />);
    expect(screen.getByText("POSTS")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWERS")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWING")).toBeInTheDocument();
    const dashes = screen.getAllByText("-");
    expect(dashes).toHaveLength(3);
  });

  test("renders input fields when isEditing is true", () => {
    const editingProps = { ...mockProps, isEditing: true };
    render(<UserProfileCard {...editingProps} />);
    expect(screen.getByDisplayValue("John Doe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("@johndoe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("This is a bio.")).toBeInTheDocument();
  });

  test("renders placeholder cards when achievements array is empty", () => {
    const noAchievementsProps = { ...mockProps, achievements: [] };
    render(<UserProfileCard {...noAchievementsProps} />);
    const emptyCards = document.querySelectorAll(".achievement-card--empty");
    expect(emptyCards).toHaveLength(2);
  });

  test("calls onAddAchievement when Add Achievement button is clicked", () => {
    const onAddAchievement = vi.fn();
    const editingProps = { ...mockProps, isEditing: true, onAddAchievement };
    render(<UserProfileCard {...editingProps} />);
    fireEvent.click(screen.getByText("+ Add achievement"));
    expect(onAddAchievement).toHaveBeenCalledTimes(1);
  });

  test("calls onRemoveAchievement with correct index when Remove is clicked", () => {
    const onRemoveAchievement = vi.fn();
    const editingProps = { ...mockProps, isEditing: true, onRemoveAchievement };
    render(<UserProfileCard {...editingProps} />);
    fireEvent.click(screen.getByText("Remove"));
    expect(onRemoveAchievement).toHaveBeenCalledWith(0);
  });

  test("renders achievement title and subtitle", () => {
    render(<UserProfileCard {...mockProps} />);
    expect(screen.getByText("Gold Medalist")).toBeInTheDocument();
    expect(screen.getByText("2023 Nationals")).toBeInTheDocument();
  });

  test("calls onFieldChange when user types in name input", () => {
    const onFieldChange = vi.fn();
    const editingProps = { ...mockProps, isEditing: true, onFieldChange };
    render(<UserProfileCard {...editingProps} />);
    fireEvent.change(screen.getByDisplayValue("John Doe"), { target: { value: "Jane Doe" } });
    expect(onFieldChange).toHaveBeenCalledWith("name", "Jane Doe");
  });

  test("calls onFieldChange when user types in bio input", () => {
    const onFieldChange = vi.fn();
    const editingProps = { ...mockProps, isEditing: true, onFieldChange };
    render(<UserProfileCard {...editingProps} />);
    fireEvent.change(screen.getByDisplayValue("This is a bio."), { target: { value: "Updated bio" } });
    expect(onFieldChange).toHaveBeenCalledWith("bio", "Updated bio");
  });

  test("calls onAchievementChange when user types in achievement title input", () => {
    const onAchievementChange = vi.fn();
    const editingProps = { ...mockProps, isEditing: true, onAchievementChange };
    render(<UserProfileCard {...editingProps} />);
    fireEvent.change(screen.getByDisplayValue("Gold Medalist"), { target: { value: "Silver Medalist" } });
    expect(onAchievementChange).toHaveBeenCalledWith(0, "title", "Silver Medalist");
  });
});
